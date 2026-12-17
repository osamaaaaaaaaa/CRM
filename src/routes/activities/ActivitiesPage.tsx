import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { canWriteBusiness } from '../../features/auth/permissions';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime, isOverdue } from '../../lib/format';
import { ACTIVITY_KIND_OPTIONS, formatActivityKind } from '../../lib/options';
import {
  useActivitiesPageQuery,
  useActivityTabCountsQuery,
} from '../../features/activities/queries';
import type { ActivitySort, ActivityTab } from '../../features/activities/api';
import {
  useDeleteActivityMutation,
  useUpdateActivityMutation,
} from '../../features/activities/mutations';
import { PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { CheckIcon, EditIcon, PlusIcon, TrashIcon } from '../../components/ui/Icons';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const TABS: Array<{ key: ActivityTab; label: string }> = [
  { key: 'all', label: ar.activities.tabAll },
  { key: 'pending', label: ar.activities.tabPending },
  { key: 'today', label: ar.activities.tabToday },
  { key: 'overdue', label: ar.activities.tabOverdue },
  { key: 'completed', label: ar.activities.tabCompleted },
];

export function ActivitiesPage({ tenantRole }: { tenantRole: string | null }) {
  // The chain's viewer gate: a viewer reads the list and cannot add or complete an activity.
  const canWrite = canWriteBusiness(tenantRole);
  const navigate = useNavigate();
  const { notify } = useToast();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab') as ActivityTab | null;
  const tab: ActivityTab = TABS.some((entry) => entry.key === tabParam)
    ? (tabParam as ActivityTab)
    : 'all';

  const state = useTableState({
    defaultSort: 'due_at',
    defaultDir: 'asc',
    filterKeys: ['kind'],
  });

  const listParams = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as ActivitySort,
    dir: state.dir,
    search: state.search,
    kind: state.filters.kind ?? '',
    tab,
  };

  const activitiesQuery = useActivitiesPageQuery(listParams);
  const countsQuery = useActivityTabCountsQuery();
  const updateActivity = useUpdateActivityMutation();
  const deleteActivity = useDeleteActivityMutation();
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const rows = activitiesQuery.data?.rows ?? [];
  const total = activitiesQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    activitiesQuery.isSuccess
  );

  function setTab(next: ActivityTab) {
    const query = new URLSearchParams(params);
    query.set('tab', next);
    query.delete('page');
    setParams(query, { replace: true });
  }

  async function handleConfirmDelete() {
    if (!deleteTargetId) return;
    await deleteActivity.mutateAsync(deleteTargetId);
    setDeleteTargetId(null);
    notify(ar.common.toastDeleted);
  }

  if (activitiesQuery.isError && isPermissionError(activitiesQuery.error))
    return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.activities.title}</h2>
          <p className="text-xs text-slate-500">{ar.activities.subtitle}</p>
        </div>
        {canWrite ? (
          <Button onClick={() => navigate('/activities/new')}>
            <PlusIcon />
            {ar.activities.addButton}
          </Button>
        ) : null}
      </div>

      <div className="crm-card space-y-3 rounded-xl p-3.5">
        <div
          role="tablist"
          aria-label={ar.activities.title}
          className="flex flex-wrap items-center gap-1.5"
        >
          {TABS.map((entry) => {
            const active = entry.key === tab;
            const count = countsQuery.data?.[entry.key];
            return (
              <button
                key={entry.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(entry.key)}
                className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs transition-all ${
                  active
                    ? 'bg-blue-600 font-semibold text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>{entry.label}</span>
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

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SearchField
            value={state.searchInput}
            onChange={state.setSearchInput}
            placeholder={ar.activities.searchPlaceholder}
          />
          <SearchableSelect
            size="sm"
            value={state.filters.kind ?? ''}
            onChange={(value) => state.setFilter('kind', value)}
            options={[{ value: '', label: ar.common.all }, ...ACTIVITY_KIND_OPTIONS]}
            placeholder={ar.activities.filterKindPlaceholder}
          />
        </div>
      </div>

      {activitiesQuery.isError && !isPermissionError(activitiesQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(activitiesQuery.error)}
          onRetry={() => void activitiesQuery.refetch()}
        />
      ) : activitiesQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <EmptyState
          message={ar.activities.empty}
          actionLabel={canWrite ? ar.activities.addButton : undefined}
          onAction={canWrite ? () => navigate('/activities/new') : undefined}
        />
      ) : (
        <div className="crm-card rounded-xl">
          {activitiesQuery.isPending ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="h-12 animate-shimmer rounded-lg" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-slate-400">{ar.list.emptyFiltered}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {rows.map((act) => {
                const done = Boolean(act.completed_at);
                const overdue = isOverdue(act.due_at, act.completed_at);
                const related = act.lead
                  ? { href: `/leads/${act.lead.id}`, label: act.lead.name }
                  : act.deal
                    ? { href: `/deals/${act.deal.id}`, label: act.deal.title }
                    : act.contact
                      ? { href: `/contacts/${act.contact.id}`, label: act.contact.name }
                      : act.company
                        ? { href: `/companies/${act.company.id}`, label: act.company.name }
                        : null;

                return (
                  <li
                    key={act.id}
                    className="flex flex-wrap items-start justify-between gap-3 p-4 transition-colors hover:bg-blue-50/30"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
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
                        className={`mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-all active:scale-90 ${
                          done
                            ? 'animate-check-pop border-emerald-500 bg-emerald-500 text-white shadow-2xs'
                            : 'border-slate-300 bg-white hover:border-blue-500'
                        }`}
                      >
                        {done ? <CheckIcon className="h-3 w-3" /> : null}
                      </button>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            {formatActivityKind(act.kind)}
                          </span>
                          <p
                            className={`text-sm font-semibold ${
                              done ? 'text-slate-400 line-through' : 'text-slate-900'
                            }`}
                          >
                            {act.subject}
                          </p>
                          <PriorityBadge priority={act.priority} />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          {act.due_at ? (
                            <span className={overdue ? 'font-semibold text-rose-600' : ''}>
                              {fillTemplate(ar.activities.duePrefix, {
                                date: formatCairoDateTime(act.due_at),
                              })}
                            </span>
                          ) : null}
                          {related ? (
                            <Link
                              to={related.href}
                              className="font-semibold text-blue-600 hover:underline"
                            >
                              {related.label}
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Link
                        to={`/activities/${act.id}/edit`}
                        title={ar.common.edit}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                      >
                        <EditIcon />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(act.id)}
                        title={ar.common.delete}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <Pager
            page={page}
            pageSize={state.pageSize}
            total={total}
            onPage={state.setPage}
            onPageSize={state.setPageSize}
            disabled={activitiesQuery.isFetching}
          />
        </div>
      )}

      <ConfirmDialog
        open={deleteTargetId !== null}
        title={ar.activities.deleteConfirmTitle}
        message={ar.activities.deleteConfirmMessage}
        confirmLabel={ar.common.delete}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </section>
  );
}
