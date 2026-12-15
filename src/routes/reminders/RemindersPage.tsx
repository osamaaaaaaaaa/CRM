import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDateTime } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useRemindersQuery } from '../../features/reminders/queries';
import { useNow } from '../../features/reminders/useNow';
import { relativeDueLabel } from '../../features/reminders/relative';
import { bucketFor } from '../../features/reminders/schedule';
import type { Reminder } from '../../features/reminders/types';
import { useLeadsQuery } from '../../features/leads/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ClockIcon, PlusIcon } from '../../components/ui/Icons';
import { ReminderActions } from '../../components/reminders/ReminderActions';
import { ReminderForm } from '../../components/reminders/ReminderForm';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type SectionKey = 'overdue' | 'today' | 'upcoming';

export function RemindersPage() {
  const now = useNow(30_000);
  const remindersQuery = useRemindersQuery();
  const leadsQuery = useLeadsQuery();
  const dealsQuery = useDealsQuery();

  const [composerOpen, setComposerOpen] = useState(false);

  const leadById = useMemo(
    () => new Map((leadsQuery.data ?? []).map((lead) => [lead.id, lead.name])),
    [leadsQuery.data]
  );
  const dealById = useMemo(
    () => new Map((dealsQuery.data ?? []).map((deal) => [deal.id, deal.title])),
    [dealsQuery.data]
  );

  const sections = useMemo(() => {
    const groups: Record<SectionKey, Reminder[]> = { overdue: [], today: [], upcoming: [] };
    for (const item of remindersQuery.data ?? []) {
      const bucket = bucketFor(item.due_at, item.completed_at, now);
      if (bucket === 'done') continue;
      groups[bucket].push(item);
    }
    return groups;
  }, [remindersQuery.data, now]);

  const total = sections.overdue.length + sections.today.length + sections.upcoming.length;

  const sectionMeta: Array<{
    key: SectionKey;
    title: string;
    empty: string;
    accent: string;
  }> = [
    {
      key: 'overdue',
      title: fillTemplate(ar.reminders.bucketOverdueCount, { count: sections.overdue.length }),
      empty: ar.reminders.emptyOverdue,
      accent: 'border-s-rose-500',
    },
    {
      key: 'today',
      title: fillTemplate(ar.reminders.bucketTodayCount, { count: sections.today.length }),
      empty: ar.reminders.emptyToday,
      accent: 'border-s-blue-500',
    },
    {
      key: 'upcoming',
      title: fillTemplate(ar.reminders.bucketUpcomingCount, { count: sections.upcoming.length }),
      empty: ar.reminders.emptyUpcoming,
      accent: 'border-s-slate-300',
    },
  ];

  function renderRow(item: Reminder) {
    const overdue = bucketFor(item.due_at, item.completed_at, now) === 'overdue';
    const leadName = item.lead_id ? leadById.get(item.lead_id) : undefined;
    const dealTitle = item.deal_id ? dealById.get(item.deal_id) : undefined;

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

            {item.lead_id && leadName ? (
              <Link
                to={`/leads/${item.lead_id}`}
                className="font-semibold text-blue-600 hover:underline"
              >
                {ar.reminders.linkedLeadPrefix}: {leadName}
              </Link>
            ) : null}

            {item.deal_id && dealTitle ? (
              <Link
                to={`/deals/${item.deal_id}`}
                className="font-semibold text-sky-600 hover:underline"
              >
                {ar.reminders.linkedDealPrefix}: {dealTitle}
              </Link>
            ) : null}
          </div>
        </div>

        <ReminderActions reminder={item} showEdit />
      </li>
    );
  }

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

      {remindersQuery.isLoading ? (
        <LoadingState />
      ) : remindersQuery.isError ? (
        isPermissionError(remindersQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(remindersQuery.error)}
            onRetry={() => void remindersQuery.refetch()}
          />
        )
      ) : total === 0 ? (
        <EmptyState
          message={ar.reminders.emptyAll}
          actionLabel={ar.reminders.emptyAllAction}
          onAction={() => setComposerOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          {sectionMeta.map((section) => (
            <div
              key={section.key}
              className="crm-card animate-card-rise rounded-xl overflow-hidden"
            >
              <div className={`border-s-4 ${section.accent} bg-slate-50/70 px-4 py-2.5`}>
                <p className="text-xs font-bold text-slate-700">{section.title}</p>
              </div>
              {sections[section.key].length === 0 ? (
                <p className="px-4 py-4 text-xs text-slate-400">{section.empty}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {sections[section.key].map((item) => renderRow(item))}
                </ul>
              )}
            </div>
          ))}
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
