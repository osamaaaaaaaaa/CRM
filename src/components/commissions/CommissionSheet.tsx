import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n';
import { cairoDayKey, formatMoneyEGP } from '../../lib/format';
import { mapErrorToArabic } from '../../lib/errors';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { useProjectsQuery } from '../../features/projects/queries';
import {
  useCreateCommissionMutation,
  useSaveCommissionSharesMutation,
  useUpdateCommissionMutation,
} from '../../features/commissions/mutations';
import { useDealsWithoutCommissionQuery } from '../../features/commissions/queries';
import { fetchCommissionNotes } from '../../features/commissions/api';
import {
  bpToPercent,
  expectedCommissionMinor,
  percentToBp,
  splitCommission,
} from '../../features/commissions/split';
import type { CommissionRow } from '../../features/commissions/types';
import { Button } from '../ui/Button';
import { DateField } from '../ui/DateField';
import { Input, Textarea } from '../ui/Input';
import { SearchableSelect, type SelectOption } from '../ui/SearchableSelect';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/useToast';

interface AgentRow {
  agentId: string;
  percent: string;
}

/**
 * The commission form. It is mounted fresh for each deal (`key`), so every field starts from
 * the record it is editing and no reset effect is needed.
 */
function CommissionForm({
  commission,
  currentUserId,
  onClose,
}: {
  commission: CommissionRow | null;
  currentUserId: string | null;
  onClose: () => void;
}) {
  const { notify } = useToast();
  const teamQuery = useTeamQuery();
  const projectsQuery = useProjectsQuery();
  const dealsQuery = useDealsWithoutCommissionQuery({ enabled: !commission });
  const createCommission = useCreateCommissionMutation();
  const updateCommission = useUpdateCommissionMutation();
  const saveShares = useSaveCommissionSharesMutation();

  const [dealId, setDealId] = useState(commission?.deal_id ?? '');
  const [projectId, setProjectId] = useState(commission?.project_id ?? '');
  const [rateText, setRateText] = useState(commission ? bpToPercent(commission.rate_bp) : '2.5');
  const [rateEdited, setRateEdited] = useState(Boolean(commission));
  const [agents, setAgents] = useState<AgentRow[]>(
    commission && commission.shares.length > 0
      ? commission.shares.map((share) => ({
          agentId: share.agent_id,
          percent: bpToPercent(share.share_bp),
        }))
      : [{ agentId: currentUserId ?? '', percent: '100' }]
  );
  const [dueDate, setDueDate] = useState(commission?.due_date ?? '');
  const [reference, setReference] = useState(commission?.reference ?? '');
  // The list RPC does not return the note, so an edited commission starts with what is
  // stored and only sends the note back when the person actually changed it.
  const [notes, setNotes] = useState(commission?.notes ?? '');
  const [notesTouched, setNotesTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const memberOptions: SelectOption[] = useMemo(
    () =>
      (teamQuery.data ?? [])
        .filter((member) => member.status === 'active')
        .map((member) => ({
          value: member.user_id,
          label: personName(member) || t.commissions.agentLabel,
        })),
    [teamQuery.data]
  );
  const projectOptions: SelectOption[] = useMemo(
    () => [
      { value: '', label: t.commissions.noProject },
      ...(projectsQuery.data ?? []).map((project) => ({
        value: project.id,
        label: project.name,
        sublabel: project.developer ?? undefined,
      })),
    ],
    [projectsQuery.data]
  );
  const dealOptions: SelectOption[] = useMemo(
    () =>
      (dealsQuery.data ?? []).map((deal) => ({
        value: deal.id,
        label: deal.title,
        sublabel: formatMoneyEGP(deal.amount_minor),
      })),
    [dealsQuery.data]
  );

  const selectedDeal = (dealsQuery.data ?? []).find((deal) => deal.id === dealId) ?? null;
  const baseMinor = commission ? commission.base_minor : (selectedDeal?.amount_minor ?? 0);
  const rateBp = percentToBp(rateText);
  const expectedMinor = rateBp === null ? 0 : expectedCommissionMinor(baseMinor, rateBp);

  const sharesForSave = agents
    .map((agent) => ({ agentId: agent.agentId, shareBp: percentToBp(agent.percent) ?? 0 }))
    .filter((agent) => agent.agentId && agent.shareBp > 0);
  const totalShareBp = sharesForSave.reduce((sum, share) => sum + share.shareBp, 0);
  const preview = splitCommission(expectedMinor, sharesForSave);
  const unallocated = expectedMinor - preview.reduce((sum, share) => sum + share.amountMinor, 0);

  function chooseProject(value: string) {
    setProjectId(value);
    if (rateEdited) return;
    const project = (projectsQuery.data ?? []).find((row) => row.id === value);
    if (project) setRateText(bpToPercent(project.commission_rate_bp));
  }

  useEffect(() => {
    if (!commission || commission.notes !== undefined) return;
    let active = true;
    void fetchCommissionNotes(commission.id).then((stored) => {
      if (active && stored !== null) setNotes(stored);
    });
    return () => {
      active = false;
    };
  }, [commission]);

  async function submit() {
    if (createCommission.isPending || updateCommission.isPending || saveShares.isPending) return;
    setError(null);

    if (!commission && !dealId) {
      setError(t.commissions.missingDeal);
      return;
    }
    if (rateBp === null) {
      setError(t.commissions.rateRange);
      return;
    }
    if (sharesForSave.length === 0) {
      setError(t.commissions.missingAgent);
      return;
    }
    if (totalShareBp > 10000) {
      setError(t.commissions.sharesOver);
      return;
    }

    try {
      let id = commission?.id ?? '';
      if (commission) {
        await updateCommission.mutateAsync({
          id: commission.id,
          patch: {
            project_id: projectId || null,
            rate_bp: rateBp,
            due_date: dueDate || null,
            reference: reference.trim() || null,
            ...(notesTouched ? { notes: notes.trim() || null } : {}),
          },
        });
      } else {
        const created = await createCommission.mutateAsync({
          deal_id: dealId,
          project_id: projectId || null,
          rate_bp: rateBp,
          due_date: dueDate || null,
          reference: reference.trim() || null,
          notes: notes.trim() || null,
        });
        id = created.id;
      }
      await saveShares.mutateAsync({ commissionId: id, shares: sharesForSave });
      notify(t.commissions.saved);
      onClose();
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  return (
    <div className="space-y-4">
      {commission ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
          <p className="text-xs font-semibold text-slate-900">{commission.deal_title}</p>
          <p className="text-[11px] text-slate-500">
            {formatMoneyEGP(commission.base_minor)}
            {commission.project_name ? ` · ${commission.project_name}` : ''}
          </p>
        </div>
      ) : (
        <SearchableSelect
          label={t.commissions.dealLabel}
          value={dealId}
          onChange={setDealId}
          options={dealOptions}
          placeholder={t.commissions.dealPlaceholder}
        />
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SearchableSelect
          label={t.commissions.projectLabel}
          value={projectId}
          onChange={chooseProject}
          options={projectOptions}
          placeholder={t.commissions.projectPlaceholder}
        />
        <Input
          label={t.commissions.rateLabel}
          value={rateText}
          inputMode="decimal"
          suffix="%"
          onChange={(event) => {
            setRateText(event.target.value);
            setRateEdited(true);
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
        <div>
          <p className="text-[11px] text-slate-500">{t.commissions.baseLabel}</p>
          <p className="text-sm font-bold text-slate-900 tabular-nums">
            {formatMoneyEGP(baseMinor)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">{t.commissions.expectedLabel}</p>
          <p className="text-sm font-bold text-blue-700 tabular-nums">
            {formatMoneyEGP(expectedMinor)}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-800">{t.commissions.agentsTitle}</p>
            <p className="text-[11px] text-slate-500">{t.commissions.agentsHint}</p>
          </div>
          {agents.length < 2 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAgents((rows) => [...rows, { agentId: '', percent: '0' }])}
            >
              {t.commissions.addAgent}
            </Button>
          ) : null}
        </div>

        {agents.map((agent, index) => {
          const share = preview.find((row) => row.agentId === agent.agentId);
          return (
            <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_7rem_auto]">
              <SearchableSelect
                value={agent.agentId}
                onChange={(value) =>
                  setAgents((rows) =>
                    rows.map((row, rowIndex) =>
                      rowIndex === index ? { ...row, agentId: value } : row
                    )
                  )
                }
                options={memberOptions}
                placeholder={t.commissions.agentLabel}
                size="sm"
              />
              <Input
                label={t.commissions.shareLabel}
                value={agent.percent}
                inputMode="decimal"
                suffix="%"
                onChange={(event) =>
                  setAgents((rows) =>
                    rows.map((row, rowIndex) =>
                      rowIndex === index ? { ...row, percent: event.target.value } : row
                    )
                  )
                }
              />
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <span className="text-xs font-semibold text-slate-700 tabular-nums">
                  {share ? formatMoneyEGP(share.amountMinor) : formatMoneyEGP(0)}
                </span>
                {agents.length > 1 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setAgents((rows) => rows.filter((_, rowIndex) => rowIndex !== index))
                    }
                  >
                    {t.commissions.removeAgent}
                  </Button>
                ) : null}
              </div>
            </div>
          );
        })}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
          <span className={totalShareBp > 10000 ? 'font-semibold text-rose-600' : 'text-slate-500'}>
            {t.commissions.totalShare}: {bpToPercent(totalShareBp) || '0'}%
          </span>
          {unallocated > 0 ? (
            <span className="text-slate-500">
              {t.commissions.unassigned}: {formatMoneyEGP(unallocated)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DateField label={t.commissions.dueDateLabel} value={dueDate} onChange={setDueDate} />
        <Input
          label={t.commissions.referenceLabel}
          value={reference}
          placeholder={t.commissions.referencePlaceholder}
          onChange={(event) => setReference(event.target.value)}
        />
      </div>

      <Textarea
        label={t.commissions.notesLabel}
        rows={2}
        value={notes}
        onChange={(event) => {
          setNotes(event.target.value);
          setNotesTouched(true);
        }}
      />

      <p className="text-[11px] text-slate-400">{t.commissions.hint}</p>
      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <Button variant="secondary" onClick={onClose}>
          {t.common.cancel}
        </Button>
        <Button
          onClick={() => void submit()}
          disabled={
            createCommission.isPending || updateCommission.isPending || saveShares.isPending
          }
        >
          {t.common.save}
        </Button>
      </div>
    </div>
  );
}

interface CommissionSheetProps {
  open: boolean;
  onClose: () => void;
  /** The commission being edited, or null to record a new one. */
  commission?: CommissionRow | null;
  currentUserId?: string | null;
}

/** One sheet for recording and editing a commission, from the deal to the split. */
export function CommissionSheet({
  open,
  onClose,
  commission = null,
  currentUserId = null,
}: CommissionSheetProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={commission ? t.commissions.sheetEditTitle : t.commissions.sheetNewTitle}
      subtitle={t.commissions.sheetSubtitle}
      size="lg"
    >
      <CommissionForm
        key={commission?.id ?? 'new'}
        commission={commission}
        currentUserId={currentUserId}
        onClose={onClose}
      />
    </Sheet>
  );
}

interface CommissionStatusSheetProps {
  open: boolean;
  onClose: () => void;
  commission: CommissionRow | null;
  /** The state the person is moving the commission to. */
  next: 'due' | 'paid' | null;
}

function StatusForm({
  commission,
  next,
  onClose,
}: {
  commission: CommissionRow;
  next: 'due' | 'paid';
  onClose: () => void;
}) {
  const { notify } = useToast();
  const updateCommission = useUpdateCommissionMutation();
  const [day, setDay] = useState(
    next === 'paid'
      ? (commission.paid_date ?? cairoDayKey(new Date().toISOString()))
      : (commission.due_date ?? cairoDayKey(new Date().toISOString()))
  );
  const [reference, setReference] = useState(commission.reference ?? '');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    try {
      await updateCommission.mutateAsync({
        id: commission.id,
        patch:
          next === 'due'
            ? { status: 'due', due_date: day || null }
            : { status: 'paid', paid_date: day || null, reference: reference.trim() || null },
      });
      notify(t.commissions.statusSaved);
      onClose();
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs">
        <p className="font-semibold text-slate-900">{commission.deal_title}</p>
        <p className="text-slate-500 tabular-nums">{formatMoneyEGP(commission.expected_minor)}</p>
      </div>
      <DateField
        label={next === 'due' ? t.commissions.dueDateLabel : t.commissions.paidDateLabel}
        value={day}
        onChange={setDay}
      />
      {next === 'paid' ? (
        <Input
          label={t.commissions.referenceLabel}
          value={reference}
          placeholder={t.commissions.referencePlaceholder}
          onChange={(event) => setReference(event.target.value)}
        />
      ) : null}
      {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <Button variant="secondary" onClick={onClose}>
          {t.common.cancel}
        </Button>
        <Button onClick={() => void submit()} disabled={updateCommission.isPending}>
          {next === 'due' ? t.commissions.confirmDue : t.commissions.confirmPaid}
        </Button>
      </div>
    </div>
  );
}

/** The small sheet behind «تأكيد الاستحقاق» and «تسجيل التحصيل». */
export function CommissionStatusSheet({
  open,
  onClose,
  commission,
  next,
}: CommissionStatusSheetProps) {
  return (
    <Sheet
      open={open && Boolean(commission) && Boolean(next)}
      onClose={onClose}
      title={next === 'due' ? t.commissions.dueSheetTitle : t.commissions.paidSheetTitle}
      subtitle={next === 'due' ? t.commissions.dueSheetBody : t.commissions.paidSheetBody}
    >
      {commission && next ? (
        <StatusForm
          key={`${commission.id}-${next}`}
          commission={commission}
          next={next}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}
