import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime, isOverdue, isTodayInCairo } from '../../lib/format';
import { ACTIVITY_KIND_OPTIONS, formatActivityKind } from '../../lib/options';
import { useActivitiesQuery } from '../../features/activities/queries';
import {
  useDeleteActivityMutation,
  useUpdateActivityMutation,
} from '../../features/activities/mutations';
import { useLeadsQuery } from '../../features/leads/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import { PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { CheckIcon, EditIcon, PlusIcon, SearchIcon, TrashIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type TabKey = 'all' | 'pending' | 'today' | 'overdue' | 'completed';

export function ActivitiesPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const activitiesQuery = useActivitiesQuery();
  const leadsQuery = useLeadsQuery();
  const dealsQuery = useDealsQuery();
  const contactsQuery = useContactsQuery();
  const companiesQuery = useCompaniesQuery();

  const updateActivity = useUpdateActivityMutation();
  const deleteActivity = useDeleteActivityMutation();

  const [tab, setTab] = useState<TabKey>('all');
  const [kindFilter, setKindFilter] = useState('');
  const [search, setSearch] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const activities = useMemo(() => activitiesQuery.data ?? [], [activitiesQuery.data]);

  const leadById = useMemo(
    () => new Map((leadsQuery.data ?? []).map((l) => [l.id, l.name])),
    [leadsQuery.data]
  );
  const dealById = useMemo(
    () => new Map((dealsQuery.data ?? []).map((d) => [d.id, d.title])),
    [dealsQuery.data]
  );
  const contactById = useMemo(
    () => new Map((contactsQuery.data ?? []).map((c) => [c.id, c.name])),
    [contactsQuery.data]
  );
  const companyById = useMemo(
    () => new Map((companiesQuery.data ?? []).map((c) => [c.id, c.name])),
    [companiesQuery.data]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      if (kindFilter && a.kind !== kindFilter) return false;
      if (tab === 'pending' && a.completed_at) return false;
      if (tab === 'completed' && !a.completed_at) return false;
      if (tab === 'overdue' && !isOverdue(a.due_at, a.completed_at)) return false;
      if (tab === 'today' && !isTodayInCairo(a.due_at)) return false;
      if (!q) return true;
      return (
        a.subject.toLowerCase().includes(q) || (a.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activities, kindFilter, tab, search]);

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'all', label: ar.activities.tabAll },
    { key: 'pending', label: ar.activities.tabPending },
    { key: 'today', label: ar.activities.tabToday },
    { key: 'overdue', label: ar.activities.tabOverdue },
    { key: 'completed', label: ar.activities.tabCompleted },
  ];

  async function handleConfirmDelete() {
    if (!deleteTargetId) return;
    await deleteActivity.mutateAsync(deleteTargetId);
    setDeleteTargetId(null);
    notify(ar.common.toastDeleted);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.activities.title}</h2>
          <p className="text-xs text-slate-500">{ar.activities.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/activities/new')}>
          <PlusIcon />
          {ar.activities.addButton}
        </Button>
      </div>

      <div className="crm-card rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`h-7 rounded-lg px-3 text-xs transition-all cursor-pointer ${
                tab === t.key
                  ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ar.activities.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
          </div>
          <SearchableSelect
            size="sm"
            value={kindFilter}
            onChange={setKindFilter}
            options={[{ value: '', label: ar.common.all }, ...ACTIVITY_KIND_OPTIONS]}
            placeholder={ar.activities.filterKindPlaceholder}
          />
        </div>
      </div>

      {activitiesQuery.isLoading ? (
        <LoadingState />
      ) : activitiesQuery.isError ? (
        isPermissionError(activitiesQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(activitiesQuery.error)}
            onRetry={() => void activitiesQuery.refetch()}
          />
        )
      ) : filtered.length === 0 ? (
        <EmptyState
          message={ar.activities.empty}
          actionLabel={ar.activities.addButton}
          onAction={() => navigate('/activities/new')}
        />
      ) : (
        <div className="crm-card animate-card-rise rounded-xl divide-y divide-slate-100">
          {filtered.map((act) => {
            const done = Boolean(act.completed_at);
            const overdue = isOverdue(act.due_at, act.completed_at);

            return (
              <div
                key={act.id}
                className="flex flex-wrap items-start justify-between gap-3 p-4 transition-colors hover:bg-indigo-50/30"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    aria-label={ar.activities.toggleCompleteAria}
                    onClick={() => {
                      updateActivity.mutate({
                        id: act.id,
                        patch: { completed_at: done ? null : new Date().toISOString() },
                      });
                      if (!done) notify(ar.common.toastTaskCompleted);
                    }}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all active:scale-90 cursor-pointer ${
                      done
                        ? 'animate-check-pop border-emerald-500 bg-emerald-500 text-white shadow-2xs'
                        : 'border-slate-300 bg-white hover:border-indigo-500'
                    }`}
                  >
                    {done ? <CheckIcon className="h-3 w-3" /> : null}
                  </button>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-indigo-100 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {formatActivityKind(act.kind)}
                      </span>
                      <p
                        className={`text-sm font-semibold ${
                          done ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {act.subject}
                      </p>
                      <PriorityBadge priority={act.priority} />
                    </div>

                    {act.description ? (
                      <p className="text-xs text-slate-500">{act.description}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-0.5">
                      <span className={overdue ? 'text-rose-600 font-semibold' : ''}>
                        {formatCairoDateTime(act.due_at ?? act.created_at)}
                      </span>

                      {act.deal_id && dealById.has(act.deal_id) ? (
                        <Link
                          to={`/deals/${act.deal_id}`}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          {dealById.get(act.deal_id)}
                        </Link>
                      ) : null}

                      {act.lead_id && leadById.has(act.lead_id) ? (
                        <Link
                          to={`/leads/${act.lead_id}`}
                          className="font-semibold text-sky-600 hover:underline"
                        >
                          {leadById.get(act.lead_id)}
                        </Link>
                      ) : null}

                      {act.contact_id && contactById.has(act.contact_id) ? (
                        <Link
                          to={`/contacts/${act.contact_id}`}
                          className="font-medium text-slate-700 hover:underline"
                        >
                          {contactById.get(act.contact_id)}
                        </Link>
                      ) : null}

                      {act.company_id && companyById.has(act.company_id) ? (
                        <Link
                          to={`/companies/${act.company_id}`}
                          className="font-medium text-slate-700 hover:underline"
                        >
                          {companyById.get(act.company_id)}
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <Link
                    to={`/activities/${act.id}/edit`}
                    title={ar.common.edit}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                  >
                    <EditIcon />
                  </Link>
                  <button
                    type="button"
                    title={ar.common.delete}
                    onClick={() => setDeleteTargetId(act.id)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title={ar.activities.deleteConfirmTitle}
        message={ar.activities.deleteConfirmMessage}
        isPending={deleteActivity.isPending}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTargetId(null)}
      />
    </section>
  );
}
