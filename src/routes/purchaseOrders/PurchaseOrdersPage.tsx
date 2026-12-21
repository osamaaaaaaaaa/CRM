import { Link, useNavigate } from 'react-router-dom';
import { t } from '../../i18n';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import {
  usePurchaseOrdersPageQuery,
  usePurchaseOrderTabCountsQuery,
  usePurchaseOrderTotalsQuery,
} from '../../features/inventory/queries';
import type {
  PurchaseOrderListRow,
  PurchaseOrderSort,
  PurchaseOrderTab,
} from '../../features/inventory/api';
import { PurchaseOrderStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { PlusIcon, PurchaseOrderIcon } from '../../components/ui/Icons';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { EmptyState, ErrorState, NoPermissionState } from '../../components/ui/StateView';

const TABS: PurchaseOrderTab[] = ['all', 'draft', 'approved', 'received', 'cancelled'];

export function PurchaseOrdersPage() {
  const navigate = useNavigate();
  const state = useTableState({
    defaultSort: 'order_date',
    defaultDir: 'desc',
    filterKeys: ['status'],
  });
  const rawTab = state.filters.status ?? '';
  const tab: PurchaseOrderTab = (TABS as string[]).includes(rawTab)
    ? (rawTab as PurchaseOrderTab)
    : 'all';

  const ordersQuery = usePurchaseOrdersPageQuery({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as PurchaseOrderSort,
    dir: state.dir,
    search: state.search,
    tab,
  });
  const tabCountsQuery = usePurchaseOrderTabCountsQuery();
  const totalsQuery = usePurchaseOrderTotalsQuery();

  const rows = ordersQuery.data?.rows ?? [];
  const total = ordersQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    ordersQuery.isSuccess
  );
  const counts = tabCountsQuery.data;
  const totals = totalsQuery.data;

  const tabLabel: Record<PurchaseOrderTab, string> = {
    all: t.purchaseOrders.filterAll,
    draft: t.purchaseOrders.statuses.draft,
    approved: t.purchaseOrders.statuses.approved,
    received: t.purchaseOrders.statuses.received,
    cancelled: t.purchaseOrders.statuses.cancelled,
  };

  function supplierOf(order: PurchaseOrderListRow): string {
    if (order.supplier_company_id) return order.supplier?.name ?? order.supplier_name ?? '';
    return order.supplier_name || t.purchaseOrders.freeSupplier;
  }

  const columns: Array<Column<PurchaseOrderListRow>> = [
    {
      key: 'number',
      header: t.purchaseOrders.columns.number,
      sortKey: 'number',
      cell: (order) => (
        <Link to={`/purchase-orders/${order.id}`} className="group flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition-transform group-hover:scale-105">
            <PurchaseOrderIcon className="h-4 w-4" />
          </span>
          <span className="font-semibold text-slate-900 tabular-nums group-hover:text-blue-600">
            {order.number}
          </span>
        </Link>
      ),
    },
    {
      key: 'supplier',
      header: t.purchaseOrders.columns.supplier,
      cell: (order) => (
        <span className="text-xs font-medium text-slate-700">{supplierOf(order)}</span>
      ),
    },
    {
      key: 'orderDate',
      header: t.purchaseOrders.columns.orderDate,
      sortKey: 'order_date',
      hideBelow: 'md',
      cell: (order) => (
        <span className="text-xs text-slate-500">{formatCairoDate(order.order_date)}</span>
      ),
    },
    {
      key: 'expectedDate',
      header: t.purchaseOrders.columns.expectedDate,
      sortKey: 'expected_date',
      hideBelow: 'lg',
      cell: (order) => (
        <span className="text-xs text-slate-500">
          {order.expected_date ? formatCairoDate(order.expected_date) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: t.purchaseOrders.columns.status,
      cell: (order) => <PurchaseOrderStatusBadge status={order.status} />,
    },
    {
      key: 'total',
      header: t.purchaseOrders.columns.total,
      sortKey: 'subtotal_minor',
      align: 'end',
      cell: (order) => (
        <span className="text-xs font-bold whitespace-nowrap text-slate-900 tabular-nums">
          {formatMoneyEGP(order.subtotal_minor)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t.common.actions,
      align: 'end',
      cell: (order) => (
        <Link
          to={`/purchase-orders/${order.id}`}
          className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
        >
          {t.purchaseOrders.viewButton}
        </Link>
      ),
    },
  ];

  if (ordersQuery.isError && isPermissionError(ordersQuery.error)) return <NoPermissionState />;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{t.purchaseOrders.title}</h2>
          <p className="text-xs text-slate-500">{t.purchaseOrders.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/purchase-orders/new')}>
          <PlusIcon />
          {t.purchaseOrders.addButton}
        </Button>
      </div>

      {ordersQuery.isError && !isPermissionError(ordersQuery.error) ? (
        <ErrorState
          message={mapErrorToArabic(ordersQuery.error)}
          onRetry={() => void ordersQuery.refetch()}
        />
      ) : counts && counts.all === 0 ? (
        <EmptyState
          message={t.purchaseOrders.empty}
          actionLabel={t.purchaseOrders.addButton}
          onAction={() => navigate('/purchase-orders/new')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="crm-card animate-card-rise rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{t.purchaseOrders.kpiCount}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {counts ? counts.all : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {counts
                  ? fillTemplate(t.purchaseOrders.kpiCountHint, { drafts: counts.draft })
                  : ' '}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{t.purchaseOrders.kpiOpen}</p>
              <p className="mt-1 text-2xl font-bold text-sky-600 tabular-nums">
                {counts ? counts.draft + counts.approved : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">{t.purchaseOrders.kpiOpenHint}</p>
            </div>
            <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{t.purchaseOrders.kpiReceived}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {totals ? <AnimatedCurrency amountMinor={totals.receivedValueMinor} /> : '—'}
              </p>
            </div>
          </div>

          <div className="crm-card grid grid-cols-1 gap-2.5 rounded-xl p-3 sm:grid-cols-[1fr_auto] sm:items-center">
            <SearchField
              value={state.searchInput}
              onChange={state.setSearchInput}
              placeholder={t.purchaseOrders.searchPlaceholder}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {TABS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => state.setFilter('status', value === 'all' ? '' : value)}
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
            isLoading={ordersQuery.isPending}
            isFetching={ordersQuery.isFetching}
            isFiltered={state.isFiltered}
            emptyMessage={t.purchaseOrders.empty}
            rowKey={(order) => order.id}
            sort={state.sort}
            dir={state.dir}
            onSort={(key) => state.setSort(key)}
            renderCard={(order) => (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/purchase-orders/${order.id}`} className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900 tabular-nums">{order.number}</p>
                    <p className="text-xs text-slate-600">{supplierOf(order)}</p>
                  </Link>
                  <PurchaseOrderStatusBadge status={order.status} />
                </div>
                <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <p className="tabular-nums">{formatCairoDate(order.order_date)}</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoneyEGP(order.subtotal_minor)}
                  </p>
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
                disabled={ordersQuery.isFetching}
              />
            }
          />
        </>
      )}
    </section>
  );
}
