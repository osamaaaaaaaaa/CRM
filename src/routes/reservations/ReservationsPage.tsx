import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime } from '../../lib/format';
import { useUnitHoldsQuery, useUnitOptionsQuery } from '../../features/reservations/queries';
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
import type { HoldStatus, UnitHold } from '../../features/reservations/types';
import { useLeadsQuery } from '../../features/leads/queries';
import { useNow } from '../../features/reminders/useNow';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Input';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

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
  const holdsQuery = useUnitHoldsQuery();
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

  const unitLabel = useMemo(
    () => new Map((unitsQuery.data ?? []).map((unit) => [unit.id, unit.label])),
    [unitsQuery.data]
  );
  const leadName = useMemo(
    () => new Map((leadsQuery.data ?? []).map((lead) => [lead.id, lead.name])),
    [leadsQuery.data]
  );

  const groups = useMemo(() => {
    const active: UnitHold[] = [];
    const finished: UnitHold[] = [];
    for (const hold of holdsQuery.data ?? []) {
      if (holdBucket(hold, now) === 'finished') finished.push(hold);
      else active.push(hold);
    }
    return { active, finished: finished.slice(0, 12) };
  }, [holdsQuery.data, now]);

  if (holdsQuery.isLoading) return <LoadingState />;
  if (holdsQuery.isError) {
    if (isPermissionError(holdsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(holdsQuery.error)}
        onRetry={() => void holdsQuery.refetch()}
      />
    );
  }

  function renderRow(hold: UnitHold) {
    const bucket = holdBucket(hold, now);
    const remaining = remainingLabel(hold.expires_at, now);
    // status is a checked text column (active/released/expired/converted), so the cast is exact.
    const statusKey = statusLabelKey(hold.status as HoldStatus);
    return (
      <li
        key={hold.id}
        className="flex flex-col gap-2 p-4 transition-colors hover:bg-blue-50/30 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-900">
              {unitLabel.get(hold.unit_id) ?? ar.realEstate.reservations.colUnit}
            </p>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                bucket === 'finished'
                  ? 'bg-slate-100 text-slate-500'
                  : bucket === 'ending'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {ar.realEstate.reservations[statusKey]}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            {hold.customer_name ? <span>{hold.customer_name}</span> : null}
            {hold.customer_phone ? <span dir="ltr">{hold.customer_phone}</span> : null}
            {hold.lead_id && leadName.get(hold.lead_id) ? (
              <Link
                to={`/leads/${hold.lead_id}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                {leadName.get(hold.lead_id)}
              </Link>
            ) : null}
            <span>{formatCairoDateTime(hold.expires_at)}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {bucket !== 'finished' ? (
            <span
              className={`text-xs font-semibold ${
                bucket === 'ending' ? 'text-amber-700' : 'text-slate-600'
              }`}
            >
              {fillTemplate(
                ar.realEstate.reservations[remainingKey(remaining.unit, remaining.value)],
                { count: remaining.value }
              )}
            </span>
          ) : null}
          {hold.status === 'active' ? (
            <Button
              variant="secondary"
              onClick={() =>
                releaseHold.mutateAsync(hold.id).then(
                  () => notify(ar.realEstate.reservations.releasedToast),
                  (error) => notify(mapErrorToArabic(error))
                )
              }
              disabled={releaseHold.isPending}
            >
              {ar.realEstate.reservations.releaseButton}
            </Button>
          ) : null}
        </div>
      </li>
    );
  }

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

      <div className="crm-card overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900">
            {fillTemplate(ar.realEstate.reservations.activeTitle, { count: groups.active.length })}
          </h3>
        </div>
        {groups.active.length === 0 ? (
          <EmptyState message={ar.realEstate.reservations.emptyActive} />
        ) : (
          <ul className="divide-y divide-slate-100">{groups.active.map(renderRow)}</ul>
        )}
      </div>

      {groups.finished.length > 0 ? (
        <div className="crm-card overflow-hidden rounded-xl">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">
              {ar.realEstate.reservations.historyTitle}
            </h3>
          </div>
          <ul className="divide-y divide-slate-100">{groups.finished.map(renderRow)}</ul>
        </div>
      ) : null}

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
              (error) => notify(mapErrorToArabic(error))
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
