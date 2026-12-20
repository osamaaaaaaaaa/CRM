import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate } from '../../lib/format';
import { useTeamQuery } from '../../features/team/queries';
import { nameIndex } from '../../features/team/names';
import { canManageTenant, canWriteBusiness } from '../../features/auth/permissions';
import {
  useDormantLeadsQuery,
  useDormantSettingsQuery,
  useLogLeadContactMutation,
  useSaveDormantDaysMutation,
  type DormantKind,
  type DormantLead,
  type DormantOutcome,
} from '../../features/leads/dormant';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect, type SelectOption } from '../../components/ui/SearchableSelect';
import { Sheet } from '../../components/ui/Sheet';
import { useToast } from '../../components/ui/useToast';
import { DormantIcon, PhoneIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const OUTCOME_OPTIONS: SelectOption[] = (Object.keys(ar.dormant.outcomes) as DormantOutcome[]).map(
  (key) => ({ value: key, label: ar.dormant.outcomes[key] })
);

const KIND_OPTIONS: SelectOption[] = (Object.keys(ar.dormant.kinds) as DormantKind[]).map(
  (key) => ({ value: key, label: ar.dormant.kinds[key] })
);

export function DormantLeadsPage({
  tenantRole,
  currentUserId,
}: {
  tenantRole: string | null;
  currentUserId: string | null;
}) {
  const { notify } = useToast();
  const canManage = canManageTenant(tenantRole);
  const canWrite = canWriteBusiness(tenantRole);
  const [scope, setScope] = useState<'mine' | 'team'>('mine');
  const [days, setDays] = useState<number | null>(null);
  const [target, setTarget] = useState<DormantLead | null>(null);
  const [outcome, setOutcome] = useState<DormantOutcome>('no_answer');
  const [kind, setKind] = useState<DormantKind>('call');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  // The window is saved from the card, not from the contact sheet, so its refusal needs its
  // own line next to the field: the sheet's error is not on screen when the sheet is closed.
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const settingsQuery = useDormantSettingsQuery();
  const saveDays = useSaveDormantDaysMutation();
  const logContact = useLogLeadContactMutation();
  const teamQuery = useTeamQuery();

  const configuredDays = settingsQuery.data?.days ?? 14;
  const effectiveDays = days ?? configuredDays;
  const agentId = canManage && scope === 'team' ? '' : (currentUserId ?? '');
  const leadsQuery = useDormantLeadsQuery(effectiveDays, agentId);
  const names = useMemo(() => nameIndex(teamQuery.data ?? []), [teamQuery.data]);

  const rows = leadsQuery.data ?? [];

  async function submitContact() {
    if (!target) return;
    setError(null);
    try {
      await logContact.mutateAsync({ leadId: target.lead_id, outcome, kind, note });
      notify(ar.dormant.saved);
      setTarget(null);
      setNote('');
    } catch (caught) {
      setError(mapErrorToArabic(caught, 'save'));
    }
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.dormant.title}</h2>
        <p className="text-xs text-slate-500">{ar.dormant.subtitle}</p>
      </div>
      {canManage ? (
        <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
          {(['mine', 'team'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setScope(option)}
              className={`h-8 px-3 text-xs font-medium transition-colors ${
                scope === option ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {option === 'mine' ? ar.dormant.scopeMine : ar.dormant.scopeTeam}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  if (leadsQuery.isLoading) {
    return (
      <section className="space-y-5">
        {header}
        <LoadingState />
      </section>
    );
  }

  if (leadsQuery.isError) {
    return (
      <section className="space-y-5">
        {header}
        {isPermissionError(leadsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(leadsQuery.error)}
            onRetry={() => void leadsQuery.refetch()}
          />
        )}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {header}

      <div className="crm-card flex flex-wrap items-end justify-between gap-3 rounded-xl p-4">
        <div className="w-40">
          <Input
            label={ar.dormant.daysLabel}
            type="number"
            min={1}
            max={365}
            value={String(effectiveDays)}
            disabled={!canManage}
            onChange={(event) => setDays(Math.max(1, Number(event.target.value) || 1))}
            suffix={ar.dormant.daysSuffix}
          />
        </div>
        <p className="max-w-md text-[11px] leading-relaxed text-slate-500">{ar.dormant.daysHint}</p>
        {settingsError ? (
          <p className="w-full text-xs font-medium text-rose-600">{settingsError}</p>
        ) : null}
        {canManage && days !== null && days !== configuredDays ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={saveDays.isPending}
            onClick={() => {
              setSettingsError(null);
              void saveDays.mutateAsync(days).then(
                () => notify(ar.dormant.settingsSaved),
                (caught) => setSettingsError(mapErrorToArabic(caught, 'save'))
              );
            }}
          >
            {ar.common.save}
          </Button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          message={canManage && scope === 'team' ? ar.dormant.empty : ar.dormant.emptyAgent}
        />
      ) : (
        <div className="crm-card overflow-hidden rounded-xl">
          <ul className="divide-y divide-slate-100">
            {rows.map((lead) => (
              <li
                key={lead.lead_id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 space-y-1">
                  <Link
                    to={`/leads/${lead.lead_id}`}
                    className="text-sm font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {lead.name}
                  </Link>
                  <p className="text-[11px] text-slate-500 tabular-nums" dir="ltr">
                    {lead.phone ?? '—'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {ar.dormant.ownerLabel}:{' '}
                    {lead.owner_id
                      ? (names.get(lead.owner_id) ?? ar.dormant.unassigned)
                      : ar.dormant.unassigned}
                  </p>
                </div>

                <div className="min-w-0 text-start">
                  <p className="text-[11px] text-slate-500">{ar.dormant.lastContact}</p>
                  <p className="text-xs font-medium text-slate-800 tabular-nums">
                    {formatCairoDate(lead.last_contact_at)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {lead.last_outcome
                      ? (ar.dormant.outcomes[lead.last_outcome as DormantOutcome] ??
                        lead.last_outcome)
                      : ar.dormant.never}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 tabular-nums">
                    <DormantIcon className="h-3.5 w-3.5" />
                    {lead.days_quiet} {ar.dormant.daysSuffix}
                  </span>
                  {canWrite ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setTarget(lead);
                        setOutcome('no_answer');
                        setKind('call');
                        setNote('');
                        setError(null);
                      }}
                    >
                      <PhoneIcon />
                      {ar.dormant.logAction}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Sheet
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={ar.dormant.logTitle}
        subtitle={ar.dormant.logBody}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {ar.common.cancel}
            </Button>
            <Button onClick={() => void submitContact()} disabled={logContact.isPending}>
              {ar.dormant.save}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {target ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs">
              <p className="font-semibold text-slate-900">{target.name}</p>
              <p className="text-slate-500 tabular-nums" dir="ltr">
                {target.phone ?? '—'}
              </p>
            </div>
          ) : null}
          <SearchableSelect
            label={ar.dormant.outcomeLabel}
            value={outcome}
            onChange={(value) => setOutcome(value as DormantOutcome)}
            options={OUTCOME_OPTIONS}
          />
          <SearchableSelect
            label={ar.dormant.kindLabel}
            value={kind}
            onChange={(value) => setKind(value as DormantKind)}
            options={KIND_OPTIONS}
          />
          <Textarea
            label={ar.dormant.noteLabel}
            rows={3}
            placeholder={ar.dormant.notePlaceholder}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}
        </div>
      </Sheet>
    </section>
  );
}
