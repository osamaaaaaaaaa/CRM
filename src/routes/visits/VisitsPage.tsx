import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime } from '../../lib/format';
import { useUnitVisitsQuery } from '../../features/visits/queries';
import {
  useCreateUnitVisitMutation,
  useUpdateUnitVisitMutation,
} from '../../features/visits/mutations';
import { isOpen, visitBucket, type VisitBucket } from '../../features/visits/schedule';
import type { UnitVisit } from '../../features/visits/types';
import { useUnitOptionsQuery } from '../../features/reservations/queries';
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

const STATUS_KEYS = {
  scheduled: 'statusScheduled',
  done: 'statusDone',
  canceled: 'statusCanceled',
  no_show: 'statusNoShow',
} as const;

export function VisitsPage() {
  const now = useNow(30_000);
  const visitsQuery = useUnitVisitsQuery();
  const unitsQuery = useUnitOptionsQuery();
  const leadsQuery = useLeadsQuery();
  const createVisit = useCreateUnitVisitMutation();
  const updateVisit = useUpdateUnitVisitMutation();
  const { notify } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);

  const unitLabel = useMemo(
    () => new Map((unitsQuery.data ?? []).map((unit) => [unit.id, unit.label])),
    [unitsQuery.data]
  );
  const leadName = useMemo(
    () => new Map((leadsQuery.data ?? []).map((lead) => [lead.id, lead.name])),
    [leadsQuery.data]
  );

  const groups = useMemo(() => {
    const buckets: Record<VisitBucket, UnitVisit[]> = { today: [], upcoming: [], past: [] };
    for (const visit of visitsQuery.data ?? []) buckets[visitBucket(visit, now)].push(visit);
    buckets.past = buckets.past.slice(-10).reverse();
    return buckets;
  }, [visitsQuery.data, now]);

  if (visitsQuery.isLoading) return <LoadingState />;
  if (visitsQuery.isError) {
    if (isPermissionError(visitsQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(visitsQuery.error)}
        onRetry={() => void visitsQuery.refetch()}
      />
    );
  }

  const total = (visitsQuery.data ?? []).length;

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
        () => notify(ar.realEstate.visits.updatedToast),
        (error) => notify(mapErrorToArabic(error))
      );
  }

  function renderRow(visit: UnitVisit) {
    const statusKey = STATUS_KEYS[(visit.status as keyof typeof STATUS_KEYS) ?? 'scheduled'];
    return (
      <li
        key={visit.id}
        className="flex flex-col gap-2 p-4 transition-colors hover:bg-blue-50/30 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-900">
              {visit.title ?? ar.realEstate.visits.titleLabel}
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
              {ar.realEstate.visits[statusKey]}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            <span>{formatCairoDateTime(visit.scheduled_at)}</span>
            {visit.unit_id ? <span>{unitLabel.get(visit.unit_id) ?? '—'}</span> : null}
            {visit.lead_id && leadName.get(visit.lead_id) ? (
              <Link
                to={`/leads/${visit.lead_id}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                {leadName.get(visit.lead_id)}
              </Link>
            ) : null}
          </div>
        </div>

        {isOpen(visit) ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setStatus(visit, 'done')}>
              {ar.realEstate.visits.doneButton}
            </Button>
            <Button variant="secondary" onClick={() => setStatus(visit, 'no_show')}>
              {ar.realEstate.visits.noShowButton}
            </Button>
            <Button variant="secondary" onClick={() => setStatus(visit, 'canceled')}>
              {ar.realEstate.visits.canceledButton}
            </Button>
          </div>
        ) : null}
      </li>
    );
  }

  const sections: Array<{ key: VisitBucket; title: string; empty: string; accent: string }> = [
    {
      key: 'today',
      title: fillTemplate(ar.realEstate.visits.todayTitle, { count: groups.today.length }),
      empty: ar.realEstate.visits.emptyToday,
      accent: 'border-s-blue-500',
    },
    {
      key: 'upcoming',
      title: fillTemplate(ar.realEstate.visits.upcomingTitle, { count: groups.upcoming.length }),
      empty: ar.realEstate.visits.emptyUpcoming,
      accent: 'border-s-slate-300',
    },
    {
      key: 'past',
      title: fillTemplate(ar.realEstate.visits.pastTitle, { count: groups.past.length }),
      empty: ar.realEstate.visits.emptyPast,
      accent: 'border-s-slate-200',
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{ar.realEstate.visits.title}</h2>
          <p className="text-xs text-slate-500">{ar.realEstate.visits.subtitle}</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>{ar.realEstate.visits.newButton}</Button>
      </div>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-5 text-slate-600">
        {ar.realEstate.visits.timelineNote}
      </p>

      {total === 0 ? (
        <div className="crm-card rounded-xl">
          <EmptyState message={ar.realEstate.visits.empty} />
        </div>
      ) : (
        sections.map((section) => (
          <div
            key={section.key}
            className={`crm-card overflow-hidden rounded-xl border-s-2 ${section.accent}`}
          >
            <div className="border-b border-slate-100 px-4 py-3">
              <h3 className="text-sm font-bold text-slate-900">{section.title}</h3>
            </div>
            {groups[section.key].length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-400">{section.empty}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {groups[section.key].map((visit) => renderRow(visit))}
              </ul>
            )}
          </div>
        ))
      )}

      {dialogOpen ? (
        <VisitDialog
          units={unitsQuery.data ?? []}
          leads={(leadsQuery.data ?? []).map((lead) => ({ id: lead.id, name: lead.name }))}
          busy={createVisit.isPending}
          onClose={() => setDialogOpen(false)}
          onSubmit={(values) =>
            createVisit.mutateAsync(values).then(
              () => {
                notify(ar.realEstate.visits.createdToast);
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
      setError(ar.realEstate.visits.leadRequired);
      return;
    }
    if (!when) {
      setError(ar.realEstate.visits.whenRequired);
      return;
    }
    setError(null);
    await onSubmit({
      unit_id: unitId || null,
      lead_id: leadId,
      title: unitId ? (units.find((unit) => unit.id === unitId)?.label ?? null) : null,
      scheduled_at: new Date(when).toISOString(),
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
        <h3 className="text-sm font-bold text-slate-900">{ar.realEstate.visits.dialogTitle}</h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SearchableSelect
            label={ar.realEstate.visits.leadLabel}
            value={leadId}
            onChange={setLeadId}
            options={leads.map((lead) => ({ value: lead.id, label: lead.name }))}
          />
          <SearchableSelect
            label={ar.realEstate.visits.unitLabel}
            value={unitId}
            onChange={setUnitId}
            options={[
              { value: '', label: ar.common.none },
              ...units.map((unit) => ({ value: unit.id, label: unit.label })),
            ]}
          />
          <Input
            label={ar.realEstate.visits.whenLabel}
            type="datetime-local"
            dir="ltr"
            value={when}
            onChange={(event) => setWhen(event.target.value)}
          />
          <Input
            label={ar.realEstate.visits.durationLabel}
            type="number"
            min={15}
            step={15}
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value) || 30)}
          />
        </div>

        <Textarea
          label={ar.realEstate.visits.notesLabel}
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />

        {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="secondary" onClick={onClose}>
            {ar.realEstate.visits.cancelButton}
          </Button>
          <Button onClick={submit} disabled={busy}>
            {ar.realEstate.visits.saveButton}
          </Button>
        </div>
      </div>
    </div>
  );
}
