import { useState } from 'react';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  useDistributionOverviewQuery,
  useDistributionRulesQuery,
  useRotationMembersQuery,
} from '../../features/distribution/queries';
import {
  useRemoveDistributionRuleMutation,
  useSaveDistributionRuleMutation,
  useSaveLeadDistributionMutation,
  useSetDistributionRuleKindMutation,
} from '../../features/distribution/mutations';
import { rotationQueue } from '../../features/distribution/rotation';
import { ruleField, rotationFallback } from '../../features/distribution/plan';
import { useTeamQuery } from '../../features/team/queries';
import { emailLocalPart, nameIndex } from '../../features/team/names';
import type {
  DistributionRuleKind,
  DistributionRuleRow,
  RotationMember,
} from '../../features/distribution/types';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const RULES: DistributionRuleKind[] = ['round_robin', 'by_source', 'by_area'];

const inputClass =
  'h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 shadow-2xs outline-none focus:border-blue-400';

function roleLabel(member: RotationMember): string {
  return t.team.roles[member.role] ?? member.role;
}

/**
 * توزيع الليدز: the switch, the owner's rule, and the mappings that rule reads.
 *
 * Everything on this screen is read back from the database after a write, and the "next lead"
 * line is computed by the same rule the trigger applies, so what the owner reads here is what a
 * new lead will actually get.
 */
export function DistributionPage({ tenantRole }: { tenantRole: string | null }) {
  const { notify } = useToast();
  const overviewQuery = useDistributionOverviewQuery();
  const rotationQuery = useRotationMembersQuery();
  const rulesQuery = useDistributionRulesQuery();
  const teamQuery = useTeamQuery();
  const saveSettings = useSaveLeadDistributionMutation();
  const setRuleKind = useSetDistributionRuleKindMutation();
  const saveRule = useSaveDistributionRuleMutation();
  const removeRule = useRemoveDistributionRuleMutation();

  const [value, setValue] = useState('');
  const [memberId, setMemberId] = useState('');

  const canEdit = tenantRole === 'owner' || tenantRole === 'admin';

  if (overviewQuery.isLoading || rotationQuery.isLoading || rulesQuery.isLoading) {
    return <LoadingState />;
  }

  const failed = [overviewQuery, rotationQuery, rulesQuery].find((query) => query.isError);
  if (failed) {
    if (isPermissionError(failed.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(failed.error)}
        onRetry={() => {
          void overviewQuery.refetch();
          void rotationQuery.refetch();
          void rulesQuery.refetch();
        }}
      />
    );
  }

  const overview = overviewQuery.data;
  const enabled = overview?.enabled ?? false;
  const rule = overview?.rule ?? 'round_robin';
  const lastAssignedId = overview?.last_assigned_user_id ?? null;
  const members = rotationQuery.data ?? [];
  const rules = rulesQuery.data ?? [];
  const queue = rotationQueue(members, lastAssignedId);
  const next = rotationFallback(members, lastAssignedId);
  const lastAssigned = members.find((member) => member.user_id === lastAssignedId) ?? null;
  const field = ruleField(rule);

  // The rotation rows carry an address and nothing else, so the name comes from the
  // tenant's member list, and an address only ever contributes its handle.
  const names = nameIndex(teamQuery.data ?? []);
  const nameOf = (member: RotationMember): string =>
    names.get(member.user_id) ?? emailLocalPart(member.email);
  const nameOfUser = (userId: string): string => {
    const member = members.find((row) => row.user_id === userId);
    return member ? nameOf(member) : (names.get(userId) ?? '');
  };

  async function toggle() {
    try {
      await saveSettings.mutateAsync(!enabled);
      notify(enabled ? t.distribution.toastDisabled : t.distribution.toastEnabled);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  async function chooseRule(kind: DistributionRuleKind) {
    if (kind === rule) return;
    try {
      await setRuleKind.mutateAsync(kind);
      setValue('');
      notify(t.distribution.ruleSaved);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  async function addRule() {
    if (!field || !value.trim() || !memberId) return;
    try {
      await saveRule.mutateAsync({ kind: field, value: value.trim(), userId: memberId });
      setValue('');
      notify(t.distribution.mappingSaved);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  async function dropRule(row: DistributionRuleRow) {
    try {
      await removeRule.mutateAsync(row.id);
      notify(t.distribution.mappingRemoved);
    } catch (error) {
      notify(mapErrorToArabic(error, 'save'));
    }
  }

  const ruleLabel: Record<DistributionRuleKind, string> = {
    round_robin: t.distribution.ruleRoundRobin,
    by_source: t.distribution.ruleBySource,
    by_area: t.distribution.ruleByArea,
  };

  const ruleHint: Record<DistributionRuleKind, string> = {
    round_robin: t.distribution.ruleRoundRobinHint,
    by_source: t.distribution.ruleBySourceHint,
    by_area: t.distribution.ruleByAreaHint,
  };

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t.distribution.title}</h2>
        <p className="text-xs text-slate-500">{t.distribution.subtitle}</p>
      </div>

      {!canEdit ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          {t.distribution.readOnlyNotice}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900">{t.distribution.enabledLabel}</p>
            <p className="max-w-xl text-xs leading-relaxed text-slate-500">
              {enabled ? t.distribution.enabledHint : t.distribution.disabledHint}
            </p>
          </div>

          {canEdit ? (
            <Button
              variant={enabled ? 'secondary' : 'primary'}
              onClick={() => void toggle()}
              disabled={saveSettings.isPending}
            >
              {enabled ? t.distribution.disableButton : t.distribution.enableButton}
            </Button>
          ) : (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                enabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {enabled ? t.customFields.yes : t.customFields.no}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <div className="space-y-1">
            <p className="text-xs text-slate-400">{t.distribution.ruleLabel}</p>
            <p className="text-sm font-semibold text-slate-800">{ruleLabel[rule]}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-400">{t.distribution.lastAssignedLabel}</p>
            <p className="text-sm font-semibold text-slate-800">
              {lastAssigned ? nameOf(lastAssigned) : t.distribution.nobodyLabel}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-slate-400">{t.distribution.assignedCountLabel}</p>
            <p className="text-sm font-semibold text-slate-800 tabular-nums">
              {overview?.assigned_count ?? 0}
            </p>
          </div>
        </div>
      </div>

      <div className="crm-card animate-card-rise space-y-3 rounded-xl p-5">
        <div className="space-y-1">
          <p className="text-sm font-bold text-slate-900">{t.distribution.ruleTitle}</p>
          <p className="text-xs text-slate-500">{t.distribution.ruleHint}</p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {RULES.map((kind) => {
            const active = kind === rule;
            return (
              <button
                key={kind}
                type="button"
                disabled={!canEdit || setRuleKind.isPending}
                onClick={() => void chooseRule(kind)}
                aria-pressed={active}
                className={`rounded-lg border px-3 py-2 text-start text-xs font-semibold transition-colors ${
                  active
                    ? 'border-blue-300 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                } ${canEdit ? '' : 'cursor-not-allowed opacity-70'}`}
              >
                {ruleLabel[kind]}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] leading-relaxed text-slate-500">{ruleHint[rule]}</p>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
          <p className="text-[11px] leading-relaxed text-slate-600">
            {!enabled
              ? t.distribution.planOff
              : next
                ? fillTemplate(field ? t.distribution.planByRule : t.distribution.planRoundRobin, {
                    member: nameOf(next),
                  })
                : t.distribution.emptyRotation}
          </p>
        </div>
      </div>

      {field ? (
        <div className="crm-card animate-card-rise space-y-3 rounded-xl p-5">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900">
              {field === 'source'
                ? t.distribution.mappingsTitleSource
                : t.distribution.mappingsTitleArea}
            </p>
            <p className="text-xs text-slate-500">{t.distribution.mappingsHint}</p>
          </div>

          {canEdit ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                className={inputClass}
                value={value}
                placeholder={
                  field === 'source'
                    ? t.distribution.mappingValuePlaceholderSource
                    : t.distribution.mappingValuePlaceholderArea
                }
                aria-label={
                  field === 'source'
                    ? t.distribution.mappingValueLabelSource
                    : t.distribution.mappingValueLabelArea
                }
                onChange={(event) => setValue(event.target.value)}
              />
              <select
                className={inputClass}
                value={memberId}
                aria-label={t.distribution.mappingMemberLabel}
                onChange={(event) => setMemberId(event.target.value)}
              >
                <option value="">{t.distribution.mappingMemberPlaceholder}</option>
                {members.map((member) => (
                  <option key={member.user_id} value={member.user_id}>
                    {nameOf(member)}
                  </option>
                ))}
              </select>
              <Button
                onClick={() => void addRule()}
                disabled={saveRule.isPending || !value.trim() || !memberId}
              >
                {t.distribution.mappingAdd}
              </Button>
            </div>
          ) : null}

          {rules.filter((row) => row.rule_kind === field).length === 0 ? (
            <EmptyState message={t.distribution.mappingsEmpty} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {rules
                .filter((row) => row.rule_kind === field)
                .map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-xs font-semibold text-slate-800">
                        {row.match_value}
                        <span className="mx-1.5 text-slate-300">←</span>
                        {nameOfUser(row.user_id)}
                      </p>
                      {!row.eligible ? (
                        <p className="text-[11px] leading-relaxed text-amber-700">
                          {t.distribution.mappingDead}
                        </p>
                      ) : null}
                    </div>
                    {canEdit ? (
                      <button
                        type="button"
                        className="text-[11px] font-medium text-rose-600 hover:underline"
                        disabled={removeRule.isPending}
                        onClick={() => void dropRule(row)}
                      >
                        {t.distribution.mappingRemove}
                      </button>
                    ) : null}
                  </li>
                ))}
            </ul>
          )}
        </div>
      ) : null}

      <div className="crm-card animate-card-rise space-y-3 rounded-xl p-5">
        <div className="space-y-1">
          <p className="text-sm font-bold text-slate-900">{t.distribution.orderTitle}</p>
          <p className="text-xs text-slate-500">{t.distribution.orderHint}</p>
        </div>

        {queue.length === 0 ? (
          <EmptyState message={t.distribution.emptyRotation} />
        ) : (
          <ol className="space-y-2">
            {queue.map((member) => {
              const isNext = enabled && next?.user_id === member.user_id;

              return (
                <li
                  key={member.user_id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 ${
                    isNext ? 'border-blue-200 bg-blue-50/60' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 tabular-nums">
                      {member.rotation_position}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-800">
                      {nameOf(member)}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                      {roleLabel(member)}
                    </span>
                  </div>
                  {isNext ? (
                    <span className="rounded-full border border-blue-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                      {t.distribution.nextLabel}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="text-xs font-semibold text-slate-700">{t.distribution.noteTitle}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{t.distribution.noteBody}</p>
      </div>
    </section>
  );
}
