import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import type { Json } from '../../types/database';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { parseEgpToMinor } from '../../lib/format';
import { useStagesQuery } from '../../features/deals/queries';
import { useTeamQuery } from '../../features/team/queries';
import { useAutomationRulesQuery } from '../../features/automation/queries';
import { useCreateRuleMutation, useUpdateRuleMutation } from '../../features/automation/mutations';
import { describeRule } from '../../features/automation/rules';
import type {
  AutomationRule,
  RuleAction,
  RuleCondition,
  RuleTriggerType,
} from '../../features/automation/types';
import type { PipelineStage } from '../../features/deals/types';
import type { TeamMember } from '../../features/team/types';
import { personName } from '../../features/team/names';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

/**
 * One rule, written the way he would say it: when this happens, if this is true, do that.
 * Every choice is a whole Arabic sentence from `ar.ts`, and the preview under the fields is
 * the same sentence the list shows, so what he reads is exactly what will run.
 */

const REMINDER_DAY_OPTIONS = [1, 2, 3, 7, 14];
const LATE_DAY_OPTIONS = [1, 7, 14, 30];

type ActionKind = 'none' | RuleAction['kind'];

interface ActionDraft {
  kind: ActionKind;
  dueInDays: number;
  userId: string;
  stageId: string;
}

const EMPTY_ACTION: ActionDraft = { kind: 'none', dueInDays: 3, userId: '', stageId: '' };

function reminderDayLabel(days: number): string {
  const table = ar.automation.reminderDue as Record<string, string>;
  return table[String(days)] ?? String(days);
}

function lateDayLabel(days: number): string {
  const table = ar.automation.daysLatePhrases as Record<string, string>;
  return table[String(days)] ?? String(days);
}

function draftFromAction(action: RuleAction | undefined, fallbackKind: ActionKind): ActionDraft {
  if (!action) return { ...EMPTY_ACTION, kind: fallbackKind };
  return {
    kind: action.kind,
    dueInDays: action.kind === 'create_reminder' ? action.dueInDays : 3,
    userId: action.kind === 'assign_owner' ? action.userId : '',
    stageId: action.kind === 'move_stage' ? action.stageId : '',
  };
}

export function RuleFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);

  const rulesQuery = useAutomationRulesQuery();
  const stagesQuery = useStagesQuery();
  const teamQuery = useTeamQuery();

  const stages = stagesQuery.data ?? [];
  const members = teamQuery.data ?? [];
  const existing = isEdit ? (rulesQuery.data ?? []).find((rule) => rule.id === id) : undefined;

  const isLoading =
    stagesQuery.isLoading || teamQuery.isLoading || (isEdit && rulesQuery.isLoading);

  if (isLoading) {
    return (
      <section className="space-y-5">
        <FormHeader isEdit={isEdit} />
        <LoadingState />
      </section>
    );
  }

  const loadError = rulesQuery.error ?? stagesQuery.error ?? teamQuery.error;
  if (loadError) {
    if (isPermissionError(loadError)) {
      return (
        <section className="space-y-5">
          <FormHeader isEdit={isEdit} />
          <NoPermissionState />
        </section>
      );
    }
    return (
      <section className="space-y-5">
        <FormHeader isEdit={isEdit} />
        <ErrorState
          message={mapErrorToArabic(loadError)}
          onRetry={() => {
            void rulesQuery.refetch();
            void stagesQuery.refetch();
            void teamQuery.refetch();
          }}
        />
      </section>
    );
  }

  if (isEdit && !existing) {
    return (
      <section className="space-y-5">
        <FormHeader isEdit={isEdit} />
        <NoPermissionState />
      </section>
    );
  }

  return (
    <RuleFormBody
      key={existing?.id ?? 'new'}
      existing={existing}
      stages={stages}
      members={members}
    />
  );
}

function FormHeader({ isEdit }: { isEdit: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          {isEdit ? ar.automation.editTitle : ar.automation.newTitle}
        </h2>
        <p className="text-xs text-slate-500">{ar.automation.subtitle}</p>
      </div>
      <Link
        to="/automation"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
      >
        <ArrowBackIcon className="h-3.5 w-3.5" />
        {ar.automation.backToRules}
      </Link>
    </div>
  );
}

interface RuleFormBodyProps {
  existing: AutomationRule | undefined;
  stages: PipelineStage[];
  members: TeamMember[];
}

function RuleFormBody({ existing, stages, members }: RuleFormBodyProps) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const createRule = useCreateRuleMutation();
  const updateRule = useUpdateRuleMutation();

  const existingCondition = existing?.condition ?? null;

  const [name, setName] = useState(existing?.name ?? '');
  const [triggerType, setTriggerType] = useState<RuleTriggerType>(
    existing?.triggerType ?? 'deal_stage'
  );
  const [stageId, setStageId] = useState(existing?.triggerStageId ?? '');
  const [conditionKind, setConditionKind] = useState<'none' | RuleCondition['kind']>(
    existingCondition ? existingCondition.kind : 'none'
  );
  const [amount, setAmount] = useState(
    existingCondition?.kind === 'deal_amount_at_least'
      ? String(existingCondition.amountMinor / 100)
      : ''
  );
  const [source, setSource] = useState(
    existingCondition?.kind === 'lead_source_is' ? existingCondition.source : ''
  );
  const [lateDays, setLateDays] = useState(
    existingCondition?.kind === 'invoice_days_late_at_least' ? String(existingCondition.days) : '7'
  );
  const [action1, setAction1] = useState<ActionDraft>(
    draftFromAction(existing?.actions[0], 'create_reminder')
  );
  const [action2, setAction2] = useState<ActionDraft>(
    draftFromAction(existing?.actions[1], 'none')
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const stageOptions: SelectOption[] = stages.map((stage) => ({
    value: stage.id,
    label: stage.name,
  }));
  const memberOptions: SelectOption[] = members.map((member) => ({
    value: member.user_id,
    label: personName(member),
  }));
  const sourceOptions: SelectOption[] = Object.entries(ar.common.sources).map(([key, label]) => ({
    value: key,
    label,
  }));

  const triggerOptions: SelectOption[] = [
    { value: 'deal_stage', label: ar.automation.triggers.deal_stage },
    { value: 'lead_created', label: ar.automation.triggers.lead_created },
    { value: 'invoice_overdue', label: ar.automation.triggers.invoice_overdue },
  ];

  const conditionOptions: SelectOption[] = [
    { value: 'none', label: ar.automation.conditions.none },
    ...(triggerType === 'deal_stage'
      ? [{ value: 'deal_amount_at_least', label: ar.automation.conditions.deal_amount_at_least }]
      : []),
    ...(triggerType === 'lead_created'
      ? [{ value: 'lead_source_is', label: ar.automation.conditions.lead_source_is }]
      : []),
    ...(triggerType === 'invoice_overdue'
      ? [
          {
            value: 'invoice_days_late_at_least',
            label: ar.automation.conditions.invoice_days_late_at_least,
          },
        ]
      : []),
  ];

  const actionOptions: SelectOption[] = [
    { value: 'create_reminder', label: ar.automation.actions.create_reminder },
    { value: 'assign_owner', label: ar.automation.actions.assign_owner },
    ...(triggerType === 'deal_stage'
      ? [{ value: 'move_stage', label: ar.automation.actions.move_stage }]
      : []),
  ];

  const secondActionOptions: SelectOption[] = [
    { value: 'none', label: ar.automation.form.actionNone },
    ...actionOptions,
  ];

  function toAction(draft: ActionDraft): RuleAction | null {
    if (draft.kind === 'create_reminder') {
      return { kind: 'create_reminder', dueInDays: draft.dueInDays };
    }
    if (draft.kind === 'assign_owner') {
      return draft.userId ? { kind: 'assign_owner', userId: draft.userId } : null;
    }
    if (draft.kind === 'move_stage') {
      return draft.stageId ? { kind: 'move_stage', stageId: draft.stageId } : null;
    }
    return null;
  }

  function toCondition(): RuleCondition | null {
    if (conditionKind === 'deal_amount_at_least') {
      const minor = parseEgpToMinor(amount);
      if (minor === null) return null;
      return { kind: 'deal_amount_at_least', amountMinor: minor };
    }
    if (conditionKind === 'lead_source_is') {
      return source ? { kind: 'lead_source_is', source } : null;
    }
    if (conditionKind === 'invoice_days_late_at_least') {
      return { kind: 'invoice_days_late_at_least', days: Number(lateDays) };
    }
    return null;
  }

  const draftActions = [toAction(action1), toAction(action2)].filter(
    (action): action is RuleAction => action !== null
  );

  const previewRule: AutomationRule = {
    id: existing?.id ?? 'preview',
    name: name.trim(),
    isActive: existing?.isActive ?? true,
    triggerType,
    triggerStageId: triggerType === 'deal_stage' ? stageId || null : null,
    condition: toCondition(),
    actions: draftActions,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    createdBy: existing?.createdBy ?? '',
  };

  const previewReady =
    previewRule.actions.length > 0 &&
    (triggerType !== 'deal_stage' || previewRule.triggerStageId !== null) &&
    (conditionKind === 'none' || previewRule.condition !== null);

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (name.trim().length === 0) next.name = ar.automation.form.needName;
    if (triggerType === 'deal_stage' && !stageId) next.stage = ar.automation.form.needStage;
    if (conditionKind === 'deal_amount_at_least' && parseEgpToMinor(amount) === null) {
      next.condition = ar.automation.form.needAmount;
    }
    if (conditionKind === 'lead_source_is' && !source) {
      next.condition = ar.automation.form.needSource;
    }
    if (action1.kind === 'assign_owner' && !action1.userId) {
      next.action1 = ar.automation.form.needMember;
    }
    if (action1.kind === 'move_stage' && !action1.stageId) {
      next.action1 = ar.automation.form.needTargetStage;
    }
    if (action2.kind === 'assign_owner' && !action2.userId) {
      next.action2 = ar.automation.form.needMember;
    }
    if (action2.kind === 'move_stage' && !action2.stageId) {
      next.action2 = ar.automation.form.needTargetStage;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save() {
    setServerError(null);
    if (!validate()) return;

    const condition = toCondition();

    // The typed condition and actions are stored as jsonb; the cast is the boundary between
    // the parsed shape the app works with and the column type the generated types declare.
    const payload = {
      name: name.trim(),
      trigger_type: triggerType,
      trigger_stage_id: triggerType === 'deal_stage' ? stageId : null,
      condition: condition === null ? null : (condition as unknown as Json),
      actions: draftActions as unknown as Json,
    };

    try {
      if (existing) {
        await updateRule.mutateAsync({ id: existing.id, patch: payload });
        notify(ar.automation.saved);
      } else {
        await createRule.mutateAsync(payload);
        notify(ar.automation.created);
      }
      navigate('/automation');
    } catch (error) {
      setServerError(mapErrorToArabic(error, 'save'));
    }
  }

  const isSaving = createRule.isPending || updateRule.isPending;
  const context = { stages, members };

  return (
    <section className="space-y-5">
      <FormHeader isEdit={Boolean(existing)} />

      {serverError ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {serverError}
        </div>
      ) : null}

      <div className="crm-card space-y-4 rounded-xl p-5">
        <Input
          label={ar.automation.form.nameLabel}
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={ar.automation.form.namePlaceholder}
          error={errors.name}
          maxLength={120}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <SearchableSelect
            label={ar.automation.form.triggerLabel}
            value={triggerType}
            onChange={(value) => {
              setTriggerType(value as RuleTriggerType);
              setConditionKind('none');
              setAction1({ ...EMPTY_ACTION, kind: 'create_reminder' });
              setAction2(EMPTY_ACTION);
            }}
            options={triggerOptions}
          />

          {triggerType === 'deal_stage' ? (
            <div className="space-y-1">
              <SearchableSelect
                label={ar.automation.form.stageLabel}
                value={stageId}
                onChange={setStageId}
                options={stageOptions}
              />
              {errors.stage ? (
                <p className="text-xs text-rose-600 text-start">{errors.stage}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <SearchableSelect
            label={ar.automation.form.conditionLabel}
            value={conditionKind}
            onChange={(value) => setConditionKind(value as 'none' | RuleCondition['kind'])}
            options={conditionOptions}
          />

          {conditionKind === 'deal_amount_at_least' ? (
            <Input
              label={ar.automation.form.amountLabel}
              name="amount"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              error={errors.condition}
            />
          ) : null}

          {conditionKind === 'lead_source_is' ? (
            <div className="space-y-1">
              <SearchableSelect
                label={ar.automation.form.sourceLabel}
                value={source}
                onChange={setSource}
                options={sourceOptions}
              />
              {errors.condition ? (
                <p className="text-xs text-rose-600 text-start">{errors.condition}</p>
              ) : null}
            </div>
          ) : null}

          {conditionKind === 'invoice_days_late_at_least' ? (
            <SearchableSelect
              label={ar.automation.form.daysLabel}
              value={lateDays}
              onChange={setLateDays}
              options={LATE_DAY_OPTIONS.map((days) => ({
                value: String(days),
                label: lateDayLabel(days),
              }))}
            />
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
            <SearchableSelect
              label={ar.automation.form.action1Label}
              value={action1.kind}
              onChange={(value) =>
                setAction1((current) => ({ ...current, kind: value as ActionKind }))
              }
              options={actionOptions}
            />
            {action1.kind === 'create_reminder' ? (
              <SearchableSelect
                label={ar.automation.form.reminderDaysLabel}
                value={String(action1.dueInDays)}
                onChange={(value) =>
                  setAction1((current) => ({ ...current, dueInDays: Number(value) }))
                }
                options={REMINDER_DAY_OPTIONS.map((days) => ({
                  value: String(days),
                  label: reminderDayLabel(days),
                }))}
              />
            ) : null}
            {action1.kind === 'assign_owner' ? (
              <SearchableSelect
                label={ar.automation.form.memberLabel}
                value={action1.userId}
                onChange={(value) => setAction1((current) => ({ ...current, userId: value }))}
                options={memberOptions}
              />
            ) : null}
            {action1.kind === 'move_stage' ? (
              <SearchableSelect
                label={ar.automation.form.targetStageLabel}
                value={action1.stageId}
                onChange={(value) => setAction1((current) => ({ ...current, stageId: value }))}
                options={stageOptions}
              />
            ) : null}
            {errors.action1 ? (
              <p className="text-xs text-rose-600 text-start">{errors.action1}</p>
            ) : null}
          </div>

          <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
            <SearchableSelect
              label={ar.automation.form.action2Label}
              value={action2.kind}
              onChange={(value) =>
                setAction2((current) => ({ ...current, kind: value as ActionKind }))
              }
              options={secondActionOptions}
            />
            {action2.kind === 'create_reminder' ? (
              <SearchableSelect
                label={ar.automation.form.reminderDaysLabel}
                value={String(action2.dueInDays)}
                onChange={(value) =>
                  setAction2((current) => ({ ...current, dueInDays: Number(value) }))
                }
                options={REMINDER_DAY_OPTIONS.map((days) => ({
                  value: String(days),
                  label: reminderDayLabel(days),
                }))}
              />
            ) : null}
            {action2.kind === 'assign_owner' ? (
              <SearchableSelect
                label={ar.automation.form.memberLabel}
                value={action2.userId}
                onChange={(value) => setAction2((current) => ({ ...current, userId: value }))}
                options={memberOptions}
              />
            ) : null}
            {action2.kind === 'move_stage' ? (
              <SearchableSelect
                label={ar.automation.form.targetStageLabel}
                value={action2.stageId}
                onChange={(value) => setAction2((current) => ({ ...current, stageId: value }))}
                options={stageOptions}
              />
            ) : null}
            {errors.action2 ? (
              <p className="text-xs text-rose-600 text-start">{errors.action2}</p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="crm-card rounded-xl border-blue-100 bg-blue-50/40 p-4">
        <p className="text-[11px] font-medium text-slate-500">{ar.automation.form.previewLabel}</p>
        <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-800">
          {previewReady ? describeRule(previewRule, context) : ar.automation.form.previewIncomplete}
        </p>
      </div>

      <div className="flex items-center justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => navigate('/automation')}>
          {ar.automation.form.cancel}
        </Button>
        <Button size="sm" onClick={() => void save()} disabled={isSaving}>
          {ar.automation.form.save}
        </Button>
      </div>
    </section>
  );
}
