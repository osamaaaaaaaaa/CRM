import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { PRIORITY_OPTIONS } from '../../lib/options';
import { useDealsPageQuery, useStagesQuery } from '../../features/deals/queries';
import { listDealsPage, type DealSort } from '../../features/deals/api';
import { useUpdateDealMutation } from '../../features/deals/mutations';
import { useDashboardSnapshotQuery } from '../../features/nav/counts';
import { cairoDateKey } from '../../features/reminders/schedule';
import type { Deal } from '../../features/deals/types';
import {
  getStageBorderAccentClass,
  getStageDotClass,
  PriorityBadge,
} from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { EditIcon, PlusIcon, SettingsIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const BOARD_PREVIEW = 12;

export function DealsPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const stagesQuery = useStagesQuery();
  const updateDeal = useUpdateDealMutation();
  const dashboardQuery = useDashboardSnapshotQuery(cairoDateKey(new Date()));

  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const state = useTableState({
    defaultSort: 'created_at',
    defaultDir: 'desc',
    filterKeys: ['stage', 'priority', 'company'],
  });

  const params = {
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as DealSort,
    dir: state.dir,
    search: state.search,
    stageId: state.filters.stage ?? '',
    priority: state.filters.priority ?? '',
    companyId: state.filters.company ?? '',
  };

  const dealsQuery = useDealsPageQuery(params);
  const stages = useMemo(() => stagesQuery.data ?? [], [stagesQuery.data]);
  const rows = dealsQuery.data?.rows ?? [];
  const total = dealsQuery.data?.total ?? 0;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, dealsQuery.isSuccess);

  // The board shows a bounded preview per stage with the stage's real count, so a thousand
  // deals in one column is a number and a link, not a scroll.
  const boardQueries = useQueries({
    queries: stages.map((stage) => ({
      queryKey: ['deals', 'board', stage.id, state.search, state.filters.priority],
      queryFn: () =>
        listDealsPage({
          page: 1,
          pageSize: BOARD_PREVIEW,
          sort: 'amount_minor',
          dir: 'desc',
          search: state.search,
          stageId: stage.id,
          priority: state.filters.priority ?? '',
        }),
      enabled: viewMode === 'board',
    })),
  });

  const stageOptions = useMemo(
    () =>
      stages.map((stage) => ({
        value: stage.id,
        label: stage.name,
        sublabel: `${stage.probability}%`,
        dotClass: getStageDotClass(stage.color),
      })),
    [stages]
  );

  const snapshot = dashboardQuery.data;

  function moveDeal(deal: Deal, stageId: string) {
    updateDeal.mutate({ id: deal.id, patch: { stage_id: stageId } });
    notify(ar.common.toastStageMoved);
  }

  const columns: Array<Column<Deal>> = [
    {
      key: 'title',
      header: ar.deals.titleLabel,
      sortKey: 'title',
      cell: (deal) => (
        <Link to={`/deals/${deal.id}`} className="font-semibold text-slate-900 hover:text-blue-600">
          {deal.title}
        </Link>
      ),
    },
    {
      key: 'stage',
      header: ar.deals.stageLabel,
      hideBelow: 'sm',
      cell: (deal) => (
        <div className="min-w-[150px]">
          <SearchableSelect
            size="sm"
            value={deal.stage_id}
            options={stageOptions}
            onChange={(nextStageId) => moveDeal(deal, nextStageId)}
          />
        </div>
      ),
    },
    {
      key: 'amount',
      header: ar.deals.amountLabel,
      sortKey: 'amount_minor',
      cell: (deal) => (
        <span className="whitespace-nowrap text-xs font-bold text-blue-600 tabular-nums">
          {formatMoneyEGP(deal.amount_minor)}
        </span>
      ),
    },
    {
      key: 'priority',
      header: ar.deals.priorityLabel,
      sortKey: 'priority',
      hideBelow: 'md',
      cell: (deal) => <PriorityBadge priority={deal.priority} />,
    },
    {
      key: 'close',
      header: ar.deals.expectedCloseLabel,
      sortKey: 'expected_close_date',
      hideBelow: 'lg',
      cell: (deal) => (
        <span className="whitespace-nowrap text-xs text-slate-500 tabular-nums">
          {formatCairoDate(deal.expected_close_date)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: ar.common.actions,
      align: 'end',
      cell: (deal) => (
        <Link
          to={`/deals/${deal.id}/edit`}
          title={ar.common.edit}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
        >
          <EditIcon />
        </Link>
      ),
    },
  ];

  if (stagesQuery.isError && isPermissionError(stagesQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.deals.title}</h2>
          <p className="text-xs text-slate-500">{ar.deals.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`h-7 cursor-pointer rounded-md px-3 transition-all ${
                viewMode === 'board'
                  ? 'bg-blue-600 font-semibold text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {ar.deals.viewBoard}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`h-7 cursor-pointer rounded-md px-3 transition-all ${
                viewMode === 'table'
                  ? 'bg-blue-600 font-semibold text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {ar.deals.viewTable}
            </button>
          </div>

          <Button variant="secondary" size="sm" onClick={() => navigate('/deals/stages')}>
            <SettingsIcon className="h-3.5 w-3.5" />
            {ar.deals.manageStagesButton}
          </Button>
          <Button size="sm" onClick={() => navigate('/deals/new')}>
            <PlusIcon />
            {ar.deals.addButton}
          </Button>
        </div>
      </div>

      {/* The four totals are sums: the database computes them, and a dash says "not counted". */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="crm-card crm-card-hover animate-card-rise stagger-1 space-y-1 rounded-xl border-t-3 border-t-blue-600 p-4">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiOpenTotal}</p>
          <p className="text-xl font-bold text-slate-900">
            {snapshot ? <AnimatedCurrency amountMinor={snapshot.openValueMinor} /> : '—'}
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-2 space-y-1 rounded-xl border-t-3 border-t-slate-500 p-4">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiWeightedTotal}</p>
          <p className="text-xl font-bold text-slate-600">
            {snapshot ? <AnimatedCurrency amountMinor={snapshot.weightedMinor} /> : '—'}
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-3 space-y-1 rounded-xl border-t-3 border-t-emerald-500 p-4">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiWonTotal}</p>
          <p className="text-xl font-bold text-emerald-600">
            {snapshot ? <AnimatedCurrency amountMinor={snapshot.wonValueMinor} /> : '—'}
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-4 space-y-1 rounded-xl border-t-3 border-t-rose-500 p-4">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiLostTotal}</p>
          <p className="text-xl font-bold text-rose-600">
            {snapshot ? <AnimatedCurrency amountMinor={snapshot.lostValueMinor} /> : '—'}
          </p>
        </div>
      </div>

      <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-3">
        <SearchField
          value={state.searchInput}
          onChange={state.setSearchInput}
          placeholder={ar.deals.searchPlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.stage ?? ''}
          onChange={(value) => state.setFilter('stage', value)}
          options={[{ value: '', label: ar.common.all }, ...stageOptions]}
          placeholder={ar.deals.filterStagePlaceholder}
        />
        <SearchableSelect
          size="sm"
          value={state.filters.priority ?? ''}
          onChange={(value) => state.setFilter('priority', value)}
          options={[{ value: '', label: ar.common.all }, ...PRIORITY_OPTIONS]}
          placeholder={ar.deals.filterPriorityPlaceholder}
        />
      </div>

      {dealsQuery.isError && !isPermissionError(dealsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(dealsQuery.error)}
          onRetry={() => void dealsQuery.refetch()}
        />
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stages
            .filter((stage) => !state.filters.stage || stage.id === state.filters.stage)
            .map((stage, index) => {
              const stageIndex = stages.findIndex((entry) => entry.id === stage.id);
              const board = boardQueries[stageIndex]?.data;
              const cards = board?.rows ?? [];
              const count = board?.total ?? 0;
              return (
                <div
                  key={stage.id}
                  className={`animate-card-rise stagger-${Math.min(index + 1, 6)} flex flex-col gap-3 rounded-xl border border-slate-200/90 border-t-3 ${getStageBorderAccentClass(
                    stage.color
                  )} bg-slate-100/70 p-3`}
                >
                  <div className="space-y-1.5 rounded-lg border border-slate-200/80 bg-white p-3 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${getStageDotClass(stage.color)}`}
                        />
                        {stage.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                        {board ? count : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="tabular-nums">
                        {ar.deals.probabilityPrefix}: {stage.probability}%
                      </span>
                      <Link
                        to={`/deals?stage=${stage.id}`}
                        onClick={() => setViewMode('table')}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        {ar.list.showAll}
                      </Link>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {cards.map((deal) => (
                      <div
                        key={deal.id}
                        className="crm-card crm-card-hover space-y-2.5 rounded-lg p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/deals/${deal.id}`}
                            className="text-xs font-bold leading-snug text-slate-900 hover:text-blue-600"
                          >
                            {deal.title}
                          </Link>
                          <PriorityBadge priority={deal.priority} />
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                          <span className="whitespace-nowrap font-bold text-blue-600 tabular-nums">
                            {formatMoneyEGP(deal.amount_minor)}
                          </span>
                          {deal.expected_close_date ? (
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {formatCairoDate(deal.expected_close_date)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    {board && count > cards.length ? (
                      <p className="px-1 text-[11px] text-slate-500 tabular-nums">
                        {fillTemplate(ar.list.previewNote, { shown: cards.length, count })}
                      </p>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/deals/new?stageId=${stage.id}`)}
                    className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white/60 text-xs font-medium text-slate-500 transition-all hover:border-blue-400 hover:bg-white hover:text-blue-600"
                  >
                    <PlusIcon />
                    <span>{ar.deals.addButton}</span>
                  </button>
                </div>
              );
            })}
        </div>
      ) : dealsQuery.isSuccess && total === 0 && !state.isFiltered ? (
        <EmptyState
          message={ar.deals.empty}
          actionLabel={ar.deals.addButton}
          onAction={() => navigate('/deals/new')}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          total={total}
          isLoading={dealsQuery.isPending}
          isFetching={dealsQuery.isFetching}
          isFiltered={state.isFiltered}
          emptyMessage={ar.deals.empty}
          rowKey={(deal) => deal.id}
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
              disabled={dealsQuery.isFetching}
            />
          }
        />
      )}
    </section>
  );
}
