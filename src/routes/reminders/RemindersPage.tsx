import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime } from '../../lib/format';
import {
  useActivitiesPageQuery,
  useActivityTabCountsQuery,
} from '../../features/activities/queries';
import type { ActivityRow, ActivitySort, ActivityTab } from '../../features/activities/api';
import { useNow } from '../../features/reminders/useNow';
import { relativeDueLabel } from '../../features/reminders/relative';
import { bucketFor } from '../../features/reminders/schedule';
import { PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ClockIcon, PlusIcon } from '../../components/ui/Icons';
import { ReminderActions } from '../../components/reminders/ReminderActions';
import { ReminderForm } from '../../components/reminders/ReminderForm';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const TABS: Array<{ key: ActivityTab; label: string; empty: string; accent: string }> = [
  {
    key: 'overdue',
    label: ar.reminders.bucketOverdue,
    empty: ar.reminders.emptyOverdue,
    accent: 'border-s-rose-500',
  },
  {
    key: 'today',
    label: ar.reminders.bucketToday,
    empty: ar.reminders.emptyToday,
    accent: 'border-s-blue-500',
  },
  {
    key: 'upcoming',
    label: ar.reminders.bucketUpcoming,
    empty: ar.reminders.emptyUpcoming,
    accent: 'border-s-slate-300',
  },
];

export function RemindersPage() {
  const now = useNow(30_000);
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: ActivityTab = TABS.some((entry) => entry.key === tabParam)
    ? (tabParam as ActivityTab)
    : 'today';

  const state = useTableState({ defaultSort: 'due_at', defaultDir: 'asc' });
  const [composerOpen, setComposerOpen] = useState(false);

  const remindersQuery = useActivitiesPageQuery({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as ActivitySort,
    dir: state.dir,
    search: state.search,
    tab,
    dueOnly: true,
  });
  const countsQuery = useActivityTabCountsQuery({ dueOnly: true });

  const rows = remindersQuery.data?.rows ?? [];
  const total = remindersQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    remindersQuery.isSuccess
  );
  const current = TABS.find((entry) => entry.key === tab) ?? TABS[1]!;

  function setTab(next: ActivityTab) {
    const query = new URLSearchParams(params);
    query.set('tab', next);
    query.delete('page');
    setParams(query, { replace: true });
  }

  function renderRow(item: ActivityRow) {
    const overdue = bucketFor(item.due_at, item.completed_at, now) === 'overdue';
    return (
      <li
        key={item.id}
        className="flex flex-col gap-2 p-4 transition-colors hover:bg-blue-50/30 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-900">{item.subject}</p>
            <PriorityBadge priority={item.priority} />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span
              className={`inline-flex items-center gap-1 ${
                overdue ? 'font-semibold text-rose-600' : 'text-slate-500'
              }`}
            >
              <ClockIcon className="h-3 w-3" />
              {formatCairoDateTime(item.due_at)}
            </span>
            <span className={overdue ? 'text-rose-500' : 'text-slate-400'}>
              {relativeDueLabel(item.due_at, now)}
            </span>

            {item.lead ? (
              <Link
                to={`/leads/${item.lead.id}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                {ar.reminders.linkedLeadPrefix}: {item.lead.name}
              </Link>
            ) : null}

            {item.deal ? (
              <Link
                to={`/deals/${item.deal.id}`}
                className="font-semibold text-sky-600 hover:underline"
              >
                {ar.reminders.linkedDealPrefix}: {item.deal.title}
              </Link>
            ) : null}
          </div>
        </div>

        <ReminderActions reminder={item} showEdit />
      </li>
    );
  }

  if (remindersQuery.isError && isPermissionError(remindersQuery.error))
    return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.reminders.title}</h2>
          <p className="text-xs text-slate-500">{ar.reminders.subtitle}</p>
        </div>
        <Button onClick={() => setComposerOpen((prev) => !prev)}>
          <PlusIcon />
          {ar.reminders.newButton}
        </Button>
      </div>

      {composerOpen ? (
        <div className="crm-card animate-popover-in rounded-xl border-blue-200 bg-blue-50/30 p-5">
          <h3 className="pb-3 text-sm font-bold text-blue-700">{ar.reminders.composerTitle}</h3>
          <ReminderForm
            defaultSubject=""
            showLinkSelects
            onCreated={() => setComposerOpen(false)}
            onCancel={() => setComposerOpen(false)}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={ar.reminders.title}
          className="inline-flex w-full rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs sm:w-auto"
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
                className={`inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 transition-all sm:flex-none ${
                  active
                    ? 'bg-blue-600 font-semibold text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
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

        <div className="sm:w-64">
          <SearchField
            value={state.searchInput}
            onChange={state.setSearchInput}
            placeholder={ar.reminders.searchPlaceholder}
          />
        </div>
      </div>

      {remindersQuery.isError && !isPermissionError(remindersQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(remindersQuery.error)}
          onRetry={() => void remindersQuery.refetch()}
        />
      ) : remindersQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <EmptyState
          message={tab === 'overdue' ? ar.reminders.emptyOverdue : current.empty}
          actionLabel={ar.reminders.emptyAllAction}
          onAction={() => setComposerOpen(true)}
        />
      ) : (
        <div className={`crm-card rounded-xl border-s-4 ${current.accent}`}>
          {remindersQuery.isPending ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-12 animate-shimmer rounded-lg" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-slate-400">{current.empty}</p>
          ) : (
            <ul className="divide-y divide-slate-100">{rows.map(renderRow)}</ul>
          )}

          <Pager
            page={page}
            pageSize={state.pageSize}
            total={total}
            onPage={state.setPage}
            onPageSize={state.setPageSize}
            disabled={remindersQuery.isFetching}
          />
        </div>
      )}

      <p className="text-center text-[11px] text-slate-400">
        <Link to="/activities" className="font-semibold text-slate-500 hover:underline">
          {ar.activities.title}
        </Link>
      </p>
    </section>
  );
}
