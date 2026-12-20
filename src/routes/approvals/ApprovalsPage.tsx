import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP, parseEgpToMinor } from '../../lib/format';
import { useTeamQuery } from '../../features/team/queries';
import { nameIndex } from '../../features/team/names';
import { useProjectsQuery } from '../../features/projects/queries';
import { canManageTenant } from '../../features/auth/permissions';
import {
  useApprovalHoldsQuery,
  useApprovalsQuery,
  useApprovalUnitsQuery,
  useDecideApprovalMutation,
  useRequestApprovalMutation,
  type ApprovalKind,
  type ApprovalRow,
} from '../../features/approvals/api';
import { Button } from '../../components/ui/Button';
import { DateField } from '../../components/ui/DateField';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { Sheet } from '../../components/ui/Sheet';
import { useToast } from '../../components/ui/useToast';
import { CheckIcon, CloseIcon, PlusIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const KIND_OPTIONS: SelectOption[] = (Object.keys(ar.approvals.kinds) as ApprovalKind[]).map(
  (key) => ({ value: key, label: ar.approvals.kinds[key] })
);

function StatusBadge({ status }: { status: ApprovalRow['status'] }) {
  const tone =
    status === 'approved'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : status === 'refused'
        ? 'border-rose-200 bg-rose-50 text-rose-700'
        : 'border-amber-200 bg-amber-50 text-amber-700';
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${tone}`}
    >
      {ar.approvals.statuses[status]}
    </span>
  );
}

export function ApprovalsPage({ tenantRole }: { tenantRole: string | null }) {
  const { notify } = useToast();
  const canManage = canManageTenant(tenantRole);
  const [tab, setTab] = useState<'pending' | 'decided'>('pending');
  const [requestOpen, setRequestOpen] = useState(false);
  const [decision, setDecision] = useState<{ row: ApprovalRow; approve: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const approvalsQuery = useApprovalsQuery();
  const teamQuery = useTeamQuery();
  const names = useMemo(() => nameIndex(teamQuery.data ?? []), [teamQuery.data]);
  const decide = useDecideApprovalMutation();

  const rows = approvalsQuery.data ?? [];
  const pending = rows.filter((row) => row.status === 'pending');
  const decided = rows.filter((row) => row.status !== 'pending');

  // An alert row links here with `?focus=<id>`: the request decides which tab is showing and
  // the row is put in view, so the link lands on the request and not on a queue of lookalikes.
  // The tab is derived, not set from an effect, so the first paint is already the right one.
  const [params, setParams] = useSearchParams();
  const focusId = params.get('focus');
  const focused = focusId ? rows.find((row) => row.id === focusId) : undefined;
  const activeTab: 'pending' | 'decided' = focused
    ? focused.status === 'pending'
      ? 'pending'
      : 'decided'
    : tab;
  const visible = activeTab === 'pending' ? pending : decided;

  function clearFocus() {
    if (!focusId) return;
    const next = new URLSearchParams(params);
    next.delete('focus');
    setParams(next, { replace: true });
  }

  useEffect(() => {
    if (!focusId || rows.length === 0) return;
    const element = document.getElementById(`approval-${focusId}`);
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focusId, rows]);

  async function submitDecision() {
    if (!decision) return;
    setError(null);
    try {
      await decide.mutateAsync({ id: decision.row.id, approve: decision.approve, note });
      notify(ar.approvals.decided);
      setDecision(null);
      setNote('');
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.approvals.title}</h2>
        <p className="text-xs text-slate-500">{ar.approvals.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
          {(['pending', 'decided'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setTab(option);
                clearFocus();
              }}
              className={`h-8 px-3 text-xs font-medium ${
                activeTab === option ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {option === 'pending'
                ? `${ar.approvals.tabPending} (${pending.length})`
                : ar.approvals.tabDecided}
            </button>
          ))}
        </div>
        <Button size="sm" onClick={() => setRequestOpen(true)}>
          <PlusIcon />
          {ar.approvals.requestButton}
        </Button>
      </div>
    </div>
  );

  if (approvalsQuery.isLoading) {
    return (
      <section className="space-y-5">
        {header}
        <LoadingState />
      </section>
    );
  }
  if (approvalsQuery.isError) {
    return (
      <section className="space-y-5">
        {header}
        {isPermissionError(approvalsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(approvalsQuery.error)}
            onRetry={() => void approvalsQuery.refetch()}
          />
        )}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {header}

      {visible.length === 0 ? (
        <EmptyState message={ar.approvals.emptyFiltered} />
      ) : (
        <div className="crm-card overflow-hidden rounded-xl">
          <ul className="divide-y divide-slate-100">
            {visible.map((row) => (
              <li
                key={row.id}
                id={`approval-${row.id}`}
                className={`p-4 ${
                  row.id === focusId ? 'bg-amber-50/60 ring-2 ring-amber-300 ring-inset' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {ar.approvals.kinds[row.kind]}
                      {row.unit_code ? ` · ${row.unit_code}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {row.project_name ?? '—'}
                      {row.kind === 'discount' && row.amount_minor !== null
                        ? ` · ${formatMoneyEGP(row.amount_minor)}`
                        : ''}
                      {row.kind === 'hold_extension' && row.extended_to
                        ? ` · ${ar.approvals.extendedToLabel} ${formatCairoDate(row.extended_to)}`
                        : ''}
                    </p>
                    <p className="text-xs text-slate-700">{row.reason}</p>
                    <p className="text-[11px] text-slate-400">
                      {ar.approvals.requestedBy}: {names.get(row.requested_by) ?? '—'}
                      {' · '}
                      {formatCairoDate(row.created_at)}
                      {row.decided_by
                        ? ` · ${ar.approvals.decidedBy}: ${names.get(row.decided_by) ?? '—'}`
                        : ''}
                    </p>
                    {row.decision_note ? (
                      <p className="text-[11px] text-slate-500">{row.decision_note}</p>
                    ) : null}
                  </div>
                  <StatusBadge status={row.status} />
                </div>

                {canManage && row.status === 'pending' ? (
                  <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setDecision({ row, approve: false });
                        setNote('');
                        setError(null);
                      }}
                    >
                      <CloseIcon />
                      {ar.approvals.refuse}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setDecision({ row, approve: true });
                        setNote('');
                        setError(null);
                      }}
                    >
                      <CheckIcon />
                      {ar.approvals.approve}
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      <RequestApprovalSheet
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        onSaved={() => {
          notify(ar.approvals.saved);
          setRequestOpen(false);
        }}
      />

      <Sheet
        open={Boolean(decision)}
        onClose={() => setDecision(null)}
        title={ar.approvals.decideTitle}
        subtitle={decision?.row.reason}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecision(null)}>
              {ar.common.cancel}
            </Button>
            <Button
              onClick={() => void submitDecision()}
              disabled={decide.isPending}
              variant={decision?.approve ? 'primary' : 'danger'}
            >
              {decision?.approve ? ar.approvals.approve : ar.approvals.refuse}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {decision?.row.kind === 'discount' && decision.row.amount_minor !== null ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
              <p className="font-semibold text-slate-900">{decision.row.unit_code ?? '—'}</p>
              <p className="text-slate-500 tabular-nums">
                {formatMoneyEGP(decision.row.amount_minor)}
              </p>
            </div>
          ) : null}
          <Textarea
            label={ar.approvals.decisionNote}
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
        </div>
      </Sheet>
    </section>
  );
}

function RequestApprovalSheet({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const request = useRequestApprovalMutation();
  const unitsQuery = useApprovalUnitsQuery({ enabled: open });
  const holdsQuery = useApprovalHoldsQuery({ enabled: open });
  const projectsQuery = useProjectsQuery();
  const [kind, setKind] = useState<ApprovalKind>('discount');
  const [unitId, setUnitId] = useState('');
  const [holdId, setHoldId] = useState('');
  const [amount, setAmount] = useState('');
  const [extendedTo, setExtendedTo] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const projectNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const project of projectsQuery.data ?? []) map.set(project.id, project.name);
    return map;
  }, [projectsQuery.data]);

  const unitOptions: SelectOption[] = (unitsQuery.data ?? []).map((unit) => ({
    value: unit.id,
    label: unit.code,
    sublabel: projectNames.get(unit.project_id) ?? undefined,
  }));
  const holdOptions: SelectOption[] = (holdsQuery.data ?? []).map((hold) => ({
    value: hold.id,
    label: hold.customer_name ?? hold.unit_id.slice(0, 8),
    sublabel: formatCairoDate(hold.expires_at),
  }));

  async function submit() {
    setError(null);
    if (
      !reason.trim() ||
      (kind === 'discount' && (!unitId || !amount)) ||
      (kind === 'hold_extension' && (!holdId || !extendedTo))
    ) {
      setError(ar.approvals.missingFields);
      return;
    }
    try {
      await request.mutateAsync({
        kind,
        unitId: kind === 'discount' ? unitId : null,
        holdId: kind === 'hold_extension' ? holdId : null,
        amountMinor: kind === 'discount' ? parseEgpToMinor(amount) : null,
        extendedTo:
          kind === 'hold_extension' ? new Date(`${extendedTo}T18:00:00`).toISOString() : null,
        reason: reason.trim(),
      });
      setUnitId('');
      setHoldId('');
      setAmount('');
      setExtendedTo('');
      setReason('');
      onSaved();
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={ar.approvals.requestTitle}
      subtitle={ar.approvals.requestBody}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {ar.common.cancel}
          </Button>
          <Button onClick={() => void submit()} disabled={request.isPending}>
            {ar.approvals.submit}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <SearchableSelect
          label={ar.approvals.kindLabel}
          value={kind}
          onChange={(value) => setKind(value as ApprovalKind)}
          options={KIND_OPTIONS}
        />
        {kind === 'discount' ? (
          <>
            <SearchableSelect
              label={ar.approvals.unitLabel}
              value={unitId}
              onChange={setUnitId}
              options={unitOptions}
              placeholder={ar.approvals.unitPlaceholder}
            />
            <Input
              label={ar.approvals.amountLabel}
              value={amount}
              inputMode="decimal"
              suffix={ar.common.egpUnit}
              onChange={(event) => setAmount(event.target.value)}
            />
          </>
        ) : (
          <>
            <SearchableSelect
              label={ar.approvals.holdLabel}
              value={holdId}
              onChange={setHoldId}
              options={holdOptions}
              placeholder={ar.approvals.holdPlaceholder}
            />
            <DateField
              label={ar.approvals.extendedToLabel}
              value={extendedTo}
              onChange={setExtendedTo}
            />
          </>
        )}
        <Textarea
          label={ar.approvals.reasonLabel}
          rows={3}
          placeholder={ar.approvals.reasonPlaceholder}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
      </div>
    </Sheet>
  );
}
