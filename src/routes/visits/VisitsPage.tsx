import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime } from '../../lib/format';
import { useUnitVisitsQuery, useVisitTabCounts } from '../../features/visits/queries';
import type { VisitRow, VisitSort, VisitTab } from '../../features/visits/api';
import {
  useCreateUnitVisitMutation,
  useUpdateUnitVisitMutation,
} from '../../features/visits/mutations';
import { isOpen } from '../../features/visits/schedule';
import type { UnitVisit } from '../../features/visits/types';
import { useUnitOptionsQuery } from '../../features/reservations/queries';
import { useLeadsQuery } from '../../features/leads/queries';
import { canWriteBusiness } from '../../features/auth/permissions';
import { Button } from '../../components/ui/Button';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { Input, Textarea } from '../../components/ui/Input';
import { MomentField } from '../../components/ui/DateField';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const STATUS_KEYS = {
  scheduled: 'statusScheduled',
  done: 'statusDone',
  canceled: 'statusCanceled',
  no_show: 'statusNoShow',
} as const;

const TABS: VisitTab[] = ['today', 'upcoming', 'past'];

export function VisitsPage({ tenantRole }: { tenantRole: string | null }) {
  const unitsQuery = useUnitOptionsQuery();
  const leadsQuery = useLeadsQuery();
  const createVisit = useCreateUnitVisitMutation();
  const updateVisit = useUpdateUnitVisitMutation();
  const { notify } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const canWrite = canWriteBusiness(tenantRole);

  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: VisitTab = tabParam === 'today' ? 'today' : tabParam === 'past' ? 'past' : 'upcoming';

  const state = useTableState({
    defaultSort: 'scheduled_at',
    defaultDir: tab === 'past' ? 'desc' : 'asc',
    filterKeys: ['status', 'project', 'lead'],
  });

  const visitsQuery = useUnitVisitsQuery({
    tab,
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as VisitSort,
    dir: state.dir,
    search: state.search,
    status: state.filters.status || undefined,
    projectId: state.filters.project || undefined,
    leadId: state.filters.lead || undefined,
  });
  const tabCountsQuery = useVisitTabCounts();

  const rows = visitsQuery.data?.rows ?? [];
  const total = visitsQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    visitsQuery.isSuccess
  );
  const counts = tabCountsQuery.data;

  const unitLabel = useMemo(
    () => new Map((unitsQuery.data ?? []).map((unit) => [unit.id, unit.label])),
    [unitsQuery.data]
  );

  function setTab(next: VisitTab) {
    const query = new URLSearchParams(params);
    query.set('tab', next);
    query.delete('page');
    setParams(query, { replace: true });
  }

  function setStatus(visit: UnitVisit, status: string) {
    updateVisit
      .mutateAsync({
        id: visit.id,
        patch: {
          status,
          completed_at: status === 'done' ? new Date().toISOString() : null,
        },
      })
      .then(
        () => notify(t.realEstate.visits.updatedToast),
        (error) => notify(mapErrorToArabic(error, 'save'))
      );
  }

  function renderRow(visit: VisitRow) {
    const statusKey = STATUS_KEYS[(visit.status as keyof typeof STATUS_KEYS) ?? 'scheduled'];
    return (
      <li
        key={visit.id}
        className="flex flex-col gap-2 p-4 transition-colors hover:bg-blue-50/30 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-900">
              {visit.title ?? t.realEstate.visits.titleLabel}
            </p>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                visit.status === 'scheduled'
                  ? 'bg-blue-50 text-blue-700'
                  : visit.status === 'done'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-500'
              }`}
            >
              {t.realEstate.visits[statusKey]}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            {/* The chain's display source: the mirrored activity's instant, falling back to
                the stored column. The tab window and the sort use the same expression, so a
                row cannot print a date that belongs in another tab. */}
            <span className="tabular-nums">
              {formatCairoDateTime(visit.effective_scheduled_at ?? visit.scheduled_at)}
            </span>
            {visit.unit_id ? (
              <span>{unitLabel.get(visit.unit_id) ?? visit.unit?.code ?? '—'}</span>
            ) : null}
            {visit.lead ? (
              <Link
                to={`/leads/${visit.lead.id}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                {visit.lead.name}
              </Link>
            ) : null}
          </div>
        </div>

        {canWrite && isOpen(visit) ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setStatus(visit, 'done')}>
              {t.realEstate.visits.doneButton}
            </Button>
            <Button variant="secondary" onClick={() => setStatus(visit, 'no_show')}>
              {t.realEstate.visits.noShowButton}
            </Button>
            <Button variant="secondary" onClick={() => setStatus(visit, 'canceled')}>
              {t.realEstate.visits.canceledButton}
            </Button>
          </div>
        ) : null}
      </li>
    );
  }

  const tabLabel: Record<VisitTab, string> = {
    today: t.realEstate.visits.tabToday,
    upcoming: t.realEstate.visits.tabUpcoming,
    past: t.realEstate.visits.tabPast,
  };

  const emptyForTab: Record<VisitTab, string> = {
    today: t.realEstate.visits.emptyToday,
    upcoming: t.realEstate.visits.emptyUpcoming,
    past: t.realEstate.visits.emptyPast,
  };

  if (visitsQuery.isError) {
    if (isPermissionError(visitsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(visitsQuery.error)}
        onRetry={() => void visitsQuery.refetch()}
      />
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.realEstate.visits.title}</h2>
          <p className="text-xs text-slate-500">{t.realEstate.visits.subtitle}</p>
        </div>
        {canWrite ? (
          <Button onClick={() => setDialogOpen(true)}>{t.realEstate.visits.newButton}</Button>
        ) : null}
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600">
        {t.realEstate.visits.timelineNote}
      </p>

      <div className="crm-card space-y-3 rounded-xl p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto] sm:items-center">
          <SearchField
            value={state.searchInput}
            onChange={state.setSearchInput}
            placeholder={t.realEstate.visits.searchPlaceholder}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {TABS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs transition-all ${
                  tab === value
                    ? 'border-blue-600 bg-blue-600 font-semibold text-white shadow-xs shadow-blue-600/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                }`}
              >
                <span>{tabLabel[value]}</span>
                <span
                  className={`tabular-nums ${tab === value ? 'text-white/80' : 'text-slate-400'}`}
                >
                  {counts ? counts[value] : '—'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="crm-card overflow-hidden rounded-xl">
        {visitsQuery.isPending ? (
          <LoadingState />
        ) : rows.length === 0 ? (
          <EmptyState message={state.isFiltered ? t.common.noResults : emptyForTab[tab]} />
        ) : (
          <>
            <ul
              className={`divide-y divide-slate-100 ${visitsQuery.isFetching ? 'opacity-60' : ''}`}
            >
              {rows.map((visit) => renderRow(visit))}
            </ul>
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={visitsQuery.isFetching}
            />
          </>
        )}
      </div>

      {dialogOpen ? (
        <VisitDialog
          units={unitsQuery.data ?? []}
          leads={(leadsQuery.data ?? []).map((lead) => ({ id: lead.id, name: lead.name }))}
          busy={createVisit.isPending}
          onClose={() => setDialogOpen(false)}
          onSubmit={(values) =>
            createVisit.mutateAsync(values).then(
              () => {
                notify(t.realEstate.visits.createdToast);
                setDialogOpen(false);
              },
              (error) => notify(mapErrorToArabic(error, 'save'))
            )
          }
        />
      ) : null}
    </section>
  );
}

interface VisitDialogProps {
  units: Array<{ id: string; label: string }>;
  leads: Array<{ id: string; name: string }>;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: {
    unit_id: string | null;
    lead_id: string;
    title: string | null;
    scheduled_at: string;
    duration_minutes: number;
    notes: string | null;
  }) => Promise<unknown>;
}

function VisitDialog({ units, leads, busy, onClose, onSubmit }: VisitDialogProps) {
  const [unitId, setUnitId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [when, setWhen] = useState('');
  const [duration, setDuration] = useState(30);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!leadId) {
      setError(t.realEstate.visits.leadRequired);
      return;
    }
    if (!when) {
      setError(t.realEstate.visits.whenRequired);
      return;
    }
    setError(null);
    await onSubmit({
      unit_id: unitId || null,
      lead_id: leadId,
      title: unitId ? (units.find((unit) => unit.id === unitId)?.label ?? null) : null,
      scheduled_at: when,
      duration_minutes: duration,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg space-y-4 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
      >
        <h3 className="text-sm font-bold text-slate-900">{t.realEstate.visits.dialogTitle}</h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SearchableSelect
            label={t.realEstate.visits.leadLabel}
            value={leadId}
            onChange={setLeadId}
            options={leads.map((lead) => ({ value: lead.id, label: lead.name }))}
          />
          <SearchableSelect
            label={t.realEstate.visits.unitLabel}
            value={unitId}
            onChange={setUnitId}
            options={[
              { value: '', label: t.common.none },
              ...units.map((unit) => ({ value: unit.id, label: unit.label })),
            ]}
          />
          <MomentField label={t.realEstate.visits.whenLabel} value={when} onChange={setWhen} />
          <Input
            label={t.realEstate.visits.durationLabel}
            type="number"
            min={15}
            step={15}
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value) || 30)}
          />
        </div>

        <Textarea
          label={t.realEstate.visits.notesLabel}
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />

        {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" onClick={onClose}>
            {t.realEstate.visits.cancelButton}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {t.realEstate.visits.saveButton}
          </Button>
        </div>
      </div>
    </div>
  );
}
