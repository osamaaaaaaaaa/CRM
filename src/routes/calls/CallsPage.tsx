import { Link, useNavigate } from 'react-router-dom';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { formatCairoDateTime } from '../../lib/format';
import { mapErrorToArabic } from '../../lib/errors';
import { useCallsPageQuery, useCallStatusCountsQuery } from '../../features/calls/queries';
import type { CallListRow, CallSort } from '../../features/calls/api';
import { useTeamQuery } from '../../features/team/queries';
import { CallStatusBadge, CallToneBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PhoneIcon, ReportsIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState } from '../../components/ui/StateView';

function durationLabel(seconds: number | null): string {
  if (seconds === null) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return fillTemplate(t.calls.durationSeconds, { seconds: String(rest) });
  return fillTemplate(t.calls.durationMinutes, {
    minutes: String(minutes),
    seconds: String(rest),
  });
}

const STATUS_OPTIONS = ['uploaded', 'transcribing', 'transcribed', 'failed', 'analysed'];

/**
 * كل المكالمات اللي على الشركة: العميل أو الصفقة، المندوب، المدة، ومزاج العميل.
 * الفلتر بالمندوب والحالة بيتنفذوا على السيرفر، والعدّاد اللي فوق من عدّاد الداتابيز مش من
 * الصفحة اللي على الشاشة.
 */
export function CallsPage() {
  const navigate = useNavigate();
  const state = useTableState({
    defaultSort: 'recorded_at',
    defaultDir: 'desc',
    filterKeys: ['owner', 'status'],
  });
  const ownerId = state.filters.owner ?? '';
  const status = state.filters.status ?? '';

  const callsQuery = useCallsPageQuery({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as CallSort,
    dir: state.dir,
    search: state.search,
    ownerId,
    status,
  });
  const countsQuery = useCallStatusCountsQuery(ownerId);
  const teamQuery = useTeamQuery();

  const rows = callsQuery.data?.rows ?? [];
  const total = callsQuery.data?.total ?? 0;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, callsQuery.isSuccess);
  const counts = countsQuery.data;

  const repNameById = new Map<string, string>();
  for (const member of teamQuery.data ?? []) repNameById.set(member.user_id, member.email);

  function recordName(call: CallListRow): string {
    if (call.lead_id) return call.lead?.name ?? t.calls.leadFallback;
    if (call.deal_id) return call.deal?.title ?? t.calls.dealFallback;
    return t.calls.recordMissing;
  }

  const columns: Array<Column<CallListRow>> = [
    {
      key: 'record',
      header: t.calls.tableRecord,
      cell: (call) => (
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{recordName(call)}</p>
          <p className="text-[11px] text-slate-400">{call.lead_id ? t.calls.lead : t.calls.deal}</p>
        </div>
      ),
    },
    {
      key: 'rep',
      header: t.calls.tableRep,
      hideBelow: 'sm',
      cell: (call) => (
        <span className="text-xs text-slate-600">
          {call.owner_id ? (repNameById.get(call.owner_id) ?? '—') : '—'}
        </span>
      ),
    },
    {
      key: 'when',
      header: t.calls.tableWhen,
      sortKey: 'recorded_at',
      cell: (call) => (
        <span className="text-xs text-slate-600 tabular-nums">
          {formatCairoDateTime(call.recorded_at)}
        </span>
      ),
    },
    {
      key: 'duration',
      header: t.calls.tableDuration,
      sortKey: 'duration_seconds',
      hideBelow: 'md',
      cell: (call) => (
        <span className="text-xs text-slate-600 tabular-nums">
          {durationLabel(call.duration_seconds)}
        </span>
      ),
    },
    {
      key: 'tone',
      header: t.calls.tableTone,
      hideBelow: 'lg',
      cell: (call) =>
        call.tone ? <CallToneBadge tone={call.tone} /> : <span className="text-slate-400">—</span>,
    },
    {
      key: 'intent',
      header: t.calls.tableIntent,
      sortKey: 'intent_score',
      hideBelow: 'lg',
      cell: (call) => (
        <span className="text-xs text-slate-600 tabular-nums">
          {call.intent_score === null ? '—' : `${call.intent_score}/100`}
        </span>
      ),
    },
    {
      key: 'status',
      header: t.calls.tableStatus,
      cell: (call) => <CallStatusBadge status={call.status} />,
    },
    {
      key: 'open',
      header: '',
      align: 'end',
      cell: (call) => (
        <Button variant="ghost" size="sm" onClick={() => navigate(`/calls/${call.id}`)}>
          {t.calls.open}
        </Button>
      ),
    },
  ];

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <PhoneIcon className="h-5 w-5 text-blue-600" />
            {t.calls.pageTitle}
          </h1>
          <p className="text-xs text-slate-500">{t.calls.pageHint}</p>
        </div>
        <Link
          to="/calls/report"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
        >
          <ReportsIcon className="h-4 w-4" />
          {t.calls.reportLink}
        </Link>
      </div>

      <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-3">
        <SearchField
          value={state.searchInput}
          onChange={state.setSearchInput}
          placeholder={t.common.searchPlaceholder}
        />
        <select
          aria-label={t.calls.repFilter}
          value={ownerId}
          onChange={(event) => state.setFilter('owner', event.target.value)}
          className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
        >
          <option value="">{t.calls.allReps}</option>
          {(teamQuery.data ?? []).map((member) => (
            <option key={member.user_id} value={member.user_id}>
              {member.email}
            </option>
          ))}
        </select>
        <select
          aria-label={t.calls.tableStatus}
          value={status}
          onChange={(event) => state.setFilter('status', event.target.value)}
          className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
        >
          <option value="">{t.common.all}</option>
          {STATUS_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {t.calls.statuses[value as keyof typeof t.calls.statuses] ?? value}
            </option>
          ))}
        </select>
      </div>

      <p className="text-[11px] text-slate-500 tabular-nums">
        {counts
          ? fillTemplate(t.calls.counts, {
              total: String(counts.all ?? 0),
              analysed: String(counts.analysed ?? 0),
            })
          : ' '}
      </p>

      {callsQuery.isError ? (
        <ErrorState
          message={mapErrorToArabic(callsQuery.error)}
          onRetry={() => void callsQuery.refetch()}
        />
      ) : counts && counts.all === 0 ? (
        <EmptyState
          message={t.calls.pageEmpty}
          actionLabel={t.calls.pageEmptyAction}
          onAction={() => navigate('/leads')}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={callsQuery.isPending}
          isFetching={callsQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={t.calls.pageEmpty}
          rowKey={(call) => call.id}
          sort={state.sort}
          dir={state.dir}
          onSort={(key) => state.setSort(key)}
          renderCard={(call) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{recordName(call)}</p>
                  <p className="text-[11px] text-slate-400">
                    {call.lead_id ? t.calls.lead : t.calls.deal} ·{' '}
                    {call.owner_id ? (repNameById.get(call.owner_id) ?? '—') : '—'}
                  </p>
                </div>
                <CallStatusBadge status={call.status} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="tabular-nums">{formatCairoDateTime(call.recorded_at)}</span>
                <span className="tabular-nums">{durationLabel(call.duration_seconds)}</span>
                {call.tone ? <CallToneBadge tone={call.tone} /> : null}
                <span className="tabular-nums">
                  {call.intent_score === null ? '—' : `${call.intent_score}/100`}
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate(`/calls/${call.id}`)}>
                {t.calls.open}
              </Button>
            </div>
          )}
          footer={
            <Pager
              page={page}
              pageSize={state.pageSize}
              total={total}
              onPage={state.setPage}
              onPageSize={state.setPageSize}
              disabled={callsQuery.isFetching}
            />
          }
        />
      )}

      <div className="crm-card rounded-xl p-4">
        <p className="mb-2 text-[11px] font-semibold text-slate-500">{t.calls.addHintTitle}</p>
        <p className="text-xs leading-relaxed text-slate-600">{t.calls.addHintBody}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link
            to="/leads"
            className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
          >
            {t.calls.goLeads}
          </Link>
          <Link
            to="/deals"
            className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
          >
            {t.calls.goDeals}
          </Link>
        </div>
      </div>
    </section>
  );
}
