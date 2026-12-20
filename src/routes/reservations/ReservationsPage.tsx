import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime } from '../../lib/format';
import { formatUnitTypeLabel } from '../../lib/options';
import {
  useUnitHoldScopeCountsQuery,
  useUnitHoldsPageQuery,
  useUnitOptionsQuery,
} from '../../features/reservations/queries';
import type { HoldRow, HoldScope, HoldSort } from '../../features/reservations/api';
import {
  useCreateUnitHoldMutation,
  useExpireUnitHoldsMutation,
  useReleaseUnitHoldMutation,
} from '../../features/reservations/mutations';
import {
  arabicCountForm,
  holdBucket,
  remainingLabel,
  statusLabelKey,
} from '../../features/reservations/expiry';
import type { HoldStatus } from '../../features/reservations/types';
import { useLeadsQuery } from '../../features/leads/queries';
import { useNow } from '../../features/reminders/useNow';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { ErrorState, NoPermissionState } from '../../components/ui/StateView';

const DURATIONS = [24, 48, 72, 168];

/** The Arabic noun form for a count, so the countdown never reads "6 ساعة". */
function remainingKey(unit: 'hours' | 'days', count: number) {
  const form = arabicCountForm(count);
  const map = {
    days: {
      one: 'remainingDaysOne',
      two: 'remainingDaysTwo',
      few: 'remainingDaysFew',
      many: 'remainingDaysMany',
    },
    hours: {
      one: 'remainingHoursOne',
      two: 'remainingHoursTwo',
      few: 'remainingHoursFew',
      many: 'remainingHoursMany',
    },
  } as const;
  return map[unit][form];
}

function daySuffix(count: number) {
  const form = arabicCountForm(count);
  return ar.realEstate.reservations[
    form === 'one' ? 'dayOne' : form === 'two' ? 'dayTwo' : form === 'few' ? 'dayFew' : 'dayMany'
  ];
}

export function ReservationsPage() {
  const now = useNow(30_000);
  const [params, setParams] = useSearchParams();
  const scopeParam = params.get('scope');
  // An alert row links here with `?focus=<hold id>`, and a hold that needs attention is on the
  // active list, so a focused link opens that tab whichever one was last used.
  const focusId = params.get('focus');
  const scope: HoldScope = scopeParam === 'finished' && !focusId ? 'finished' : 'active';

  const state = useTableState({
    defaultSort: 'expires_at',
    defaultDir: scope === 'active' ? 'asc' : 'desc',
  });

  const listParams = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as HoldSort,
    dir: state.dir,
    search: state.search,
    scope,
  };

  const holdsQuery = useUnitHoldsPageQuery(listParams);
  const countsQuery = useUnitHoldScopeCountsQuery();
  const unitsQuery = useUnitOptionsQuery();
  const leadsQuery = useLeadsQuery();
  const createHold = useCreateUnitHoldMutation();
  const releaseHold = useReleaseUnitHoldMutation();
  const expireHolds = useExpireUnitHoldsMutation();
  const { notify } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const swept = useRef(false);

  // There is no cron here: the sweep runs when the screen opens, once, and says what it closed.
  useEffect(() => {
    if (swept.current) return;
    swept.current = true;
    expireHolds.mutateAsync().then(
      (count) => {
        if (count > 0) notify(fillTemplate(ar.realEstate.reservations.expiredToast, { count }));
      },
      () => {
        /* a failed sweep is not worth an error banner: the list below still tells the truth */
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!focusId) return;
    const element = document.getElementById(`row-${focusId}`);
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focusId, holdsQuery.data?.rows.length]);

  const unitLabel = useMemo(
    () => new Map((unitsQuery.data ?? []).map((unit) => [unit.id, unit.label])),
    [unitsQuery.data]
  );
  const leadName = useMemo(
    () => new Map((leadsQuery.data ?? []).map((lead) => [lead.id, lead.name])),
    [leadsQuery.data]
  );

  const rows = holdsQuery.data?.rows ?? [];
  const total = holdsQuery.data?.total ?? 0;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, holdsQuery.isSuccess);

  function setScope(next: HoldScope) {
    const query = new URLSearchParams(params);
    query.set('scope', next);
    query.delete('page');
    setParams(query, { replace: true });
  }

  function release(hold: HoldRow) {
    void releaseHold.mutateAsync(hold.id).then(
      () => notify(ar.realEstate.reservations.releasedToast),
      (error) => notify(mapErrorToArabic(error, 'save'))
    );
  }

  function remainingText(hold: HoldRow): string {
    const remaining = remainingLabel(hold.expires_at, now);
    return fillTemplate(ar.realEstate.reservations[remainingKey(remaining.unit, remaining.value)], {
      count: remaining.value,
    });
  }

  const columns: Array<Column<HoldRow>> = [
    {
      key: 'unit',
      header: ar.realEstate.reservations.colUnit,
      cell: (hold) => (
        <span className="text-sm font-semibold text-slate-900">
          {hold.unit
            ? `${formatUnitTypeLabel(hold.unit.unit_type)} — ${hold.unit.code}`
            : (unitLabel.get(hold.unit_id) ?? ar.realEstate.reservations.colUnit)}
        </span>
      ),
    },
    {
      key: 'customer',
      header: ar.realEstate.reservations.colCustomer,
      sortKey: 'customer_name',
      cell: (hold) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-700">{hold.customer_name ?? '—'}</p>
          {hold.customer_phone ? (
            <p className="text-[11px] text-slate-500 tabular-nums" dir="ltr">
              {hold.customer_phone}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'lead',
      header: ar.realEstate.reservations.colLead,
      hideBelow: 'lg',
      cell: (hold) =>
        hold.lead_id && leadName.get(hold.lead_id) ? (
          <Link
            to={`/leads/${hold.lead_id}`}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            {leadName.get(hold.lead_id)}
          </Link>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: 'expires',
      header: ar.realEstate.reservations.colExpires,
      sortKey: 'expires_at',
      cell: (hold) => (
        <span className="whitespace-nowrap text-xs text-slate-600 tabular-nums">
          {formatCairoDateTime(hold.expires_at)}
        </span>
      ),
    },
    {
      key: 'remaining',
      header: ar.realEstate.reservations.colRemaining,
      hideBelow: 'sm',
      cell: (hold) => {
        const bucket = holdBucket(hold, now);
        return (
          <span
            className={`whitespace-nowrap text-xs font-semibold ${
              bucket === 'finished'
                ? 'text-slate-400'
                : bucket === 'ending'
                  ? 'text-amber-700'
                  : 'text-slate-600'
            }`}
          >
            {bucket === 'finished'
              ? ar.realEstate.reservations[statusLabelKey(hold.status as HoldStatus)]
              : remainingText(hold)}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: ar.common.actions,
      align: 'end',
      cell: (hold) =>
        hold.status === 'active' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => release(hold)}
            disabled={releaseHold.isPending}
          >
            {ar.realEstate.reservations.releaseButton}
          </Button>
        ) : null,
    },
  ];

  if (holdsQuery.isError && isPermissionError(holdsQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{ar.realEstate.reservations.title}</h2>
          <p className="text-xs text-slate-500">{ar.realEstate.reservations.subtitle}</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>{ar.realEstate.reservations.newButton}</Button>
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600">
        {ar.realEstate.reservations.honestNote}
      </p>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={ar.realEstate.reservations.title}
          className="inline-flex w-full rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs sm:w-auto"
        >
          {(['active', 'finished'] as HoldScope[]).map((key) => {
            const active = key === scope;
            const count = countsQuery.data?.[key];
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setScope(key)}
                className={`inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 transition-all sm:flex-none ${
                  active
                    ? 'bg-blue-600 font-semibold text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>
                  {key === 'active'
                    ? ar.realEstate.reservations.activeTab
                    : ar.realEstate.reservations.historyTab}
                </span>
                <span
                  className={`rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count === undefined ? '—' : count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="sm:w-64">
          <SearchField
            value={state.searchInput}
            onChange={state.setSearchInput}
            placeholder={ar.realEstate.reservations.searchPlaceholder}
          />
        </div>
      </div>

      {holdsQuery.isError && !isPermissionError(holdsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(holdsQuery.error)}
          onRetry={() => void holdsQuery.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={holdsQuery.isPending}
          isFetching={holdsQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={
            scope === 'active'
              ? ar.realEstate.reservations.emptyActive
              : ar.realEstate.reservations.emptyFinished
          }
          rowKey={(hold) => hold.id}
          highlightRowKey={focusId ?? undefined}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={holdsQuery.isFetching}
            />
          }
        />
      )}

      {dialogOpen ? (
        <HoldDialog
          units={unitsQuery.data ?? []}
          leads={(leadsQuery.data ?? []).map((lead) => ({ id: lead.id, name: lead.name }))}
          busy={createHold.isPending}
          onClose={() => setDialogOpen(false)}
          onSubmit={(values) =>
            createHold.mutateAsync(values).then(
              () => {
                notify(ar.realEstate.reservations.createdToast);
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

interface HoldDialogProps {
  units: Array<{ id: string; label: string }>;
  leads: Array<{ id: string; name: string }>;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: {
    unitId: string;
    hours: number;
    leadId: string | null;
    customerName: string | null;
    customerPhone: string | null;
    note: string | null;
  }) => Promise<unknown>;
}

function HoldDialog({ units, leads, busy, onClose, onSubmit }: HoldDialogProps) {
  const [unitId, setUnitId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [hours, setHours] = useState(48);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!unitId) {
      setError(ar.realEstate.reservations.unitRequired);
      return;
    }
    setError(null);
    await onSubmit({
      unitId,
      hours,
      leadId: leadId || null,
      customerName: customerName.trim() || null,
      customerPhone: customerPhone.trim() || null,
      note: note.trim() || null,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg space-y-4 rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
      >
        <h3 className="text-sm font-bold text-slate-900">
          {ar.realEstate.reservations.dialogTitle}
        </h3>

        {units.length === 0 ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            {ar.realEstate.reservations.emptyUnits}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SearchableSelect
            label={ar.realEstate.reservations.unitLabel}
            value={unitId}
            onChange={setUnitId}
            options={units.map((unit) => ({ value: unit.id, label: unit.label }))}
          />
          <SearchableSelect
            label={ar.realEstate.reservations.leadLabel}
            value={leadId}
            onChange={setLeadId}
            options={[
              { value: '', label: ar.common.none },
              ...leads.map((lead) => ({ value: lead.id, label: lead.name })),
            ]}
          />
          <Input
            label={ar.realEstate.reservations.customerLabel}
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
          />
          <Input
            label={ar.realEstate.reservations.phoneLabel}
            dir="ltr"
            value={customerPhone}
            onChange={(event) => setCustomerPhone(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-700">
            {ar.realEstate.reservations.durationLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setHours(option)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  hours === option
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                {option % 24 === 0
                  ? `${option / 24} ${daySuffix(option / 24)}`
                  : `${option} ${ar.realEstate.reservations.hoursSuffix}`}
              </button>
            ))}
            <Input
              label={ar.realEstate.reservations.customLabel}
              type="number"
              min={1}
              value={hours}
              onChange={(event) => setHours(Number(event.target.value) || 1)}
              className="w-24"
            />
          </div>
        </div>

        <Textarea
          label={ar.realEstate.reservations.noteLabel}
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />

        {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" onClick={onClose}>
            {ar.realEstate.reservations.cancelButton}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {ar.realEstate.reservations.saveButton}
          </Button>
        </div>
      </div>
    </div>
  );
}
