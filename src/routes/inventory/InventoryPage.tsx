import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { formatQuantity } from '../../features/invoices/totals';
import { stockLevel } from '../../features/inventory/levels';
import {
  useInventoryTotalsQuery,
  useStockItemsPageQuery,
  useStockTabCountsQuery,
} from '../../features/inventory/queries';
import type { StockSort, StockTab } from '../../features/inventory/api';
import type { StockItemWithStock } from '../../features/inventory/types';
import { StockLevelBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { InventoryIcon, PlusIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const TABS: StockTab[] = ['all', 'low', 'out'];

export function InventoryPage() {
  const navigate = useNavigate();
  const state = useTableState({
    defaultSort: 'name',
    defaultDir: 'asc',
    filterKeys: ['level'],
  });
  const rawTab = state.filters.level ?? '';
  const tab: StockTab = (TABS as string[]).includes(rawTab) ? (rawTab as StockTab) : 'all';

  const itemsQuery = useStockItemsPageQuery({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as StockSort,
    dir: state.dir,
    search: state.search,
    tab,
  });
  const tabCountsQuery = useStockTabCountsQuery();
  const totalsQuery = useInventoryTotalsQuery();

  const rows = itemsQuery.data?.rows ?? [];
  const total = itemsQuery.data?.total ?? 0;
  const page = usePageClamp(state.page, total, state.pageSize, state.setPage, itemsQuery.isSuccess);
  const counts = tabCountsQuery.data;
  const totals = totalsQuery.data;

  const tabLabel: Record<StockTab, string> = {
    all: ar.inventory.filterAll,
    low: ar.inventory.filterLow,
    out: ar.inventory.filterOut,
  };

  const columns: Array<Column<StockItemWithStock>> = [
    {
      key: 'code',
      header: ar.inventory.columns.code,
      sortKey: 'code',
      cell: (item) => (
        <Link to={`/inventory/${item.id}`} className="flex items-center gap-2.5 group">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition-transform group-hover:scale-105">
            <InventoryIcon className="h-4 w-4" />
          </span>
          <span className="font-semibold text-slate-900 tabular-nums group-hover:text-blue-600">
            {item.code}
          </span>
        </Link>
      ),
    },
    {
      key: 'name',
      header: ar.inventory.columns.name,
      sortKey: 'name',
      cell: (item) => (
        <span className="text-xs font-medium text-slate-700">
          {item.name}
          {!item.is_active ? (
            <span className="ms-1.5 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
              {ar.inventory.inactiveBadge}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'category',
      header: ar.inventory.columns.category,
      hideBelow: 'lg',
      cell: (item) => <span className="text-xs text-slate-500">{item.category ?? '—'}</span>,
    },
    {
      key: 'onHand',
      header: ar.inventory.columns.onHand,
      sortKey: 'on_hand_milli',
      cell: (item) => (
        <span className="text-xs font-bold whitespace-nowrap text-slate-900 tabular-nums">
          {formatQuantity(item.on_hand_milli)} {item.unit}
        </span>
      ),
    },
    {
      key: 'cost',
      header: ar.inventory.columns.cost,
      sortKey: 'cost_price_minor',
      hideBelow: 'md',
      cell: (item) => (
        <span className="text-xs whitespace-nowrap text-slate-600 tabular-nums">
          {formatMoneyEGP(item.cost_price_minor)}
        </span>
      ),
    },
    {
      key: 'sale',
      header: ar.inventory.columns.sale,
      sortKey: 'sale_price_minor',
      hideBelow: 'lg',
      cell: (item) => (
        <span className="text-xs whitespace-nowrap text-slate-600 tabular-nums">
          {formatMoneyEGP(item.sale_price_minor)}
        </span>
      ),
    },
    {
      key: 'status',
      header: ar.inventory.columns.status,
      cell: (item) => <StockLevelBadge status={stockLevel(item)} />,
    },
    {
      key: 'actions',
      header: ar.common.actions,
      align: 'end',
      cell: (item) => (
        <Link
          to={`/inventory/${item.id}`}
          className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
        >
          {ar.inventory.movementsTitle}
        </Link>
      ),
    },
  ];

  if (itemsQuery.isError && isPermissionError(itemsQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.inventory.title}</h2>
          <p className="text-xs text-slate-500">{ar.inventory.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/purchase-orders"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
          >
            <InventoryIcon className="h-4 w-4" />
            {ar.inventory.openOrders}
          </Link>
          <Button onClick={() => navigate('/inventory/new')}>
            <PlusIcon />
            {ar.inventory.addButton}
          </Button>
        </div>
      </div>

      {itemsQuery.isError && !isPermissionError(itemsQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(itemsQuery.error)}
          onRetry={() => void itemsQuery.refetch()}
        />
      ) : counts && counts.all === 0 ? (
        <EmptyState
          message={ar.inventory.empty}
          actionLabel={ar.inventory.addButton}
          onAction={() => navigate('/inventory/new')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="crm-card animate-card-rise rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.inventory.kpiCount}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {counts ? counts.all : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {totals
                  ? fillTemplate(ar.inventory.kpiCountHint, { active: totals.activeCount })
                  : ' '}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.inventory.kpiLowStock}</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
                {counts ? counts.low : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">{ar.inventory.kpiLowStockHint}</p>
            </div>
            <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.inventory.kpiStockValue}</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                {totals ? <AnimatedCurrency amountMinor={totals.stockValueMinor} /> : '—'}
              </p>
            </div>
          </div>

          <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-[1fr_auto] sm:items-center">
            <SearchField
              value={state.searchInput}
              onChange={state.setSearchInput}
              placeholder={ar.inventory.searchPlaceholder}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {TABS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => state.setFilter('level', value === 'all' ? '' : value)}
                  className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs transition-all ${
                    tab === value
                      ? 'border-blue-600 bg-blue-600 font-semibold text-white shadow-xs shadow-blue-600/20'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                  }`}
                >
                  <span>{tabLabel[value]}</span>
                  <span
                    className={`tabular-nums ${tab === value ? 'text-white/80' : 'text-slate-400'}`}
                  >
                    {counts ? counts[value] : '—'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <DataTable
            columns={columns}
            rows={rows}
            total={total}
            isLoading={itemsQuery.isPending}
            isFetching={itemsQuery.isFetching}
            isFiltered={state.isFiltered}
            emptyMessage={ar.inventory.empty}
            rowKey={(item) => item.id}
            sort={state.sort}
            dir={state.dir}
            onSort={(key) => state.setSort(key)}
            renderCard={(item) => (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/inventory/${item.id}`} className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">{item.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">{item.code}</p>
                  </Link>
                  <StockLevelBadge status={stockLevel(item)} />
                </div>
                <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <p>
                    {ar.inventory.columns.onHand}:{' '}
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatQuantity(item.on_hand_milli)} {item.unit}
                    </span>
                  </p>
                  <p className="tabular-nums">{formatMoneyEGP(item.sale_price_minor)}</p>
                </div>
              </div>
            )}
            footer={
              <Pager
                page={page}
                pageSize={state.pageSize}
                total={total}
                onPage={state.setPage}
                onPageSize={state.setPageSize}
                disabled={itemsQuery.isFetching}
              />
            }
          />
        </>
      )}
    </section>
  );
}
