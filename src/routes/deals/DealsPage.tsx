import { useEffect, useMemo, useState } from 'react';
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
import { Sheet } from '../../components/ui/Sheet';
import { ListToolbar } from '../../components/ui/ListToolbar';
import { StatStrip } from '../../components/ui/StatStrip';
import { useToast } from '../../components/ui/useToast';
import { EditIcon, PlusIcon, SettingsIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const BOARD_PREVIEW = 12;

/**
 * Which of the two layouts is on screen. The board and the phone's stage list are different
 * reads, so only the one the person can actually see is allowed to ask for its rows.
 */
function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  );
  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const update = () => setDesktop(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}

export function DealsPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const stagesQuery = useStagesQuery();
  const updateDeal = useUpdateDealMutation();
  const dashboardQuery = useDashboardSnapshotQuery(cairoDateKey(new Date()));
  const isDesktop = useIsDesktop();

  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [filtersOpen, setFiltersOpen] = useState(false);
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
      enabled: viewMode === 'board' && isDesktop,
    })),
  });

  // The phone shows one stage at a time, so each chip carries that stage's count and the
  // list underneath asks for that stage alone. A count is one row asked for, not a list.
  const chipQueries = useQueries({
    queries: stages.map((stage) => ({
      queryKey: ['deals', 'chip', stage.id, state.search, state.filters.priority],
      queryFn: () =>
        listDealsPage({
          page: 1,
          pageSize: 1,
          sort: 'created_at',
          dir: 'desc',
          search: state.search,
          stageId: stage.id,
          priority: state.filters.priority ?? '',
        }),
      enabled: stages.length > 0 && !isDesktop,
    })),
  });

  const activeStageId = state.filters.stage || (stages[0]?.id ?? '');
  const phoneQuery = useDealsPageQuery({
    ...params,
    stageId: activeStageId,
  });
  const phoneRows = phoneQuery.data?.rows ?? [];
  const phoneTotal = phoneQuery.data?.total ?? 0;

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
          <div className="hidden rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs md:inline-flex">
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

      {/* The four totals are sums: the database computes them, and a dash says "not counted".
          They sit on one line: four cards in a column pushed the first deal a screen down. */}
      <StatStrip
        items={[
          {
            label: ar.deals.kpiOpenTotal,
            value: snapshot ? <AnimatedCurrency amountMinor={snapshot.openValueMinor} /> : '—',
          },
          {
            label: ar.deals.kpiWeightedTotal,
            value: snapshot ? <AnimatedCurrency amountMinor={snapshot.weightedMinor} /> : '—',
            tone: 'slate',
          },
          {
            label: ar.deals.kpiWonTotal,
            value: snapshot ? <AnimatedCurrency amountMinor={snapshot.wonValueMinor} /> : '—',
            tone: 'emerald',
          },
          {
            label: ar.deals.kpiLostTotal,
            value: snapshot ? <AnimatedCurrency amountMinor={snapshot.lostValueMinor} /> : '—',
            tone: 'rose',
          },
        ]}
      />

      <ListToolbar
        search={state.searchInput}
        onSearch={state.setSearchInput}
        searchPlaceholder={ar.deals.searchPlaceholder}
        activeFilters={[state.filters.stage, state.filters.priority].filter(Boolean).length}
        onOpenFilters={() => setFiltersOpen(true)}
      />

      <Sheet
        open={filtersOpen}
        title={ar.deals.filtersTitle}
        subtitle={ar.deals.filtersSubtitle}
        onClose={() => setFiltersOpen(false)}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => state.clearFilters()}
              disabled={!state.isFiltered}
            >
              {ar.list.clearFilters}
            </Button>
            <Button size="sm" onClick={() => setFiltersOpen(false)}>
              {ar.deals.filtersDone}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <SearchableSelect
            label={ar.deals.filterStagePlaceholder}
            value={state.filters.stage ?? ''}
            onChange={(value) => state.setFilter('stage', value)}
            options={[{ value: '', label: ar.common.all }, ...stageOptions]}
          />
          <SearchableSelect
            label={ar.deals.filterPriorityPlaceholder}
            value={state.filters.priority ?? ''}
            onChange={(value) => state.setFilter('priority', value)}
            options={[{ value: '', label: ar.common.all }, ...PRIORITY_OPTIONS]}
          />
        </div>
      </Sheet>

      {dealsQuery.isError && !isPermissionError(dealsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(dealsQuery.error)}
          onRetry={() => void dealsQuery.refetch()}
        />
      ) : (
        <>
          {/* The phone: one stage at a time, picked from a row of chips that carries each
              stage's count. Six columns stacked one under another put the first deal two
              screens down; a chip row puts it under the thumb. */}
          <div className="space-y-3 md:hidden">
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {stages.map((stage, index) => {
                const count = chipQueries[index]?.data?.total;
                const active = stage.id === activeStageId;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => state.setFilter('stage', stage.id)}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-600 font-semibold text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        active ? 'bg-white' : getStageDotClass(stage.color)
                      }`}
                    />
                    {stage.name}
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

            {phoneQuery.isPending ? (
              <p className="px-1 py-6 text-center text-xs text-slate-400">{ar.app.loading}</p>
            ) : phoneRows.length === 0 ? (
              <EmptyState message={ar.deals.empty} />
            ) : (
              <div className="space-y-2.5">
                {phoneRows.map((deal) => (
                  <div key={deal.id} className="crm-card space-y-2.5 rounded-xl p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/deals/${deal.id}`}
                        className="min-w-0 text-sm font-bold leading-snug text-slate-900"
                      >
                        {deal.title}
                      </Link>
                      <PriorityBadge priority={deal.priority} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                      <span className="font-bold text-blue-600 tabular-nums">
                        {formatMoneyEGP(deal.amount_minor)}
                      </span>
                      {deal.expected_close_date ? (
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {formatCairoDate(deal.expected_close_date)}
                        </span>
                      ) : null}
                      <Link
                        to={`/deals/${deal.id}/edit`}
                        aria-label={ar.common.edit}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500"
                      >
                        <EditIcon />
                      </Link>
                    </div>
                  </div>
                ))}
                {/* The phone keeps the same pages as the table: the stage's deals are not a
                    preview, and the twenty-sixth has to be reachable. */}
                <div className="crm-card rounded-xl">
                  <Pager
                    page={page}
                    pageSize={state.pageSize}
                    total={phoneTotal}
                    onPage={state.setPage}
                    onPageSize={state.setPageSize}
                    disabled={phoneQuery.isFetching}
                  />
                </div>
              </div>
            )}
          </div>

          {/* The desktop keeps the board: it has the room for every stage at once. */}
          <div className="hidden md:block">
            {viewMode === 'board' ? (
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
          </div>
        </>
      )}
    </section>
  );
}
