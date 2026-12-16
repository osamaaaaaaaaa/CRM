import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { usePurchaseOrdersQuery } from '../../features/inventory/queries';
import { useCompaniesQuery } from '../../features/companies/queries';
import type { PurchaseOrderStatus } from '../../features/inventory/types';
import { PurchaseOrderStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { PlusIcon, PurchaseOrderIcon, SearchIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type StatusTab = 'all' | PurchaseOrderStatus;

const TABS: StatusTab[] = ['all', 'draft', 'approved', 'received', 'cancelled'];

export function PurchaseOrdersPage() {
  const navigate = useNavigate();
  const ordersQuery = usePurchaseOrdersQuery();
  const companiesQuery = useCompaniesQuery();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<StatusTab>('all');

  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);

  const supplierNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const company of companiesQuery.data ?? []) map.set(company.id, company.name);
    return map;
  }, [companiesQuery.data]);

  function supplierOf(companyId: string | null, freeText: string): string {
    if (companyId) return supplierNames.get(companyId) ?? freeText ?? '';
    return freeText || ar.purchaseOrders.freeSupplier;
  }

  const counts = useMemo(() => {
    const base: Record<StatusTab, number> = {
      all: orders.length,
      draft: 0,
      approved: 0,
      received: 0,
      cancelled: 0,
    };
    for (const order of orders) {
      const status = order.status as PurchaseOrderStatus;
      if (status in base) base[status] += 1;
    }
    return base;
  }, [orders]);

  const receivedValueMinor = useMemo(
    () =>
      orders
        .filter((order) => order.status === 'received')
        .reduce((sum, order) => sum + order.subtotal_minor, 0),
    [orders]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (tab !== 'all' && order.status !== tab) return false;
      if (!query) return true;
      const supplier = supplierOf(order.supplier_company_id, order.supplier_name);
      return order.number.toLowerCase().includes(query) || supplier.toLowerCase().includes(query);
    });
    // supplierOf reads the company map, which is part of the dependency below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, search, tab, supplierNames]);

  const tabLabel: Record<StatusTab, string> = {
    all: ar.purchaseOrders.filterAll,
    draft: ar.purchaseOrders.statuses.draft,
    approved: ar.purchaseOrders.statuses.approved,
    received: ar.purchaseOrders.statuses.received,
    cancelled: ar.purchaseOrders.statuses.cancelled,
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.purchaseOrders.title}</h2>
          <p className="text-xs text-slate-500">{ar.purchaseOrders.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/purchase-orders/new')}>
          <PlusIcon />
          {ar.purchaseOrders.addButton}
        </Button>
      </div>

      {ordersQuery.isLoading ? (
        <LoadingState />
      ) : ordersQuery.isError ? (
        isPermissionError(ordersQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(ordersQuery.error)}
            onRetry={() => void ordersQuery.refetch()}
          />
        )
      ) : orders.length === 0 ? (
        <EmptyState
          message={ar.purchaseOrders.empty}
          actionLabel={ar.purchaseOrders.addButton}
          onAction={() => navigate('/purchase-orders/new')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="crm-card animate-card-rise rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.purchaseOrders.kpiCount}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{counts.all}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {fillTemplate(ar.purchaseOrders.kpiCountHint, { drafts: counts.draft })}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.purchaseOrders.kpiOpen}</p>
              <p className="mt-1 text-2xl font-bold text-sky-600 tabular-nums">
                {counts.draft + counts.approved}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">{ar.purchaseOrders.kpiOpenHint}</p>
            </div>
            <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.purchaseOrders.kpiReceived}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                <AnimatedCurrency amountMinor={receivedValueMinor} />
              </p>
            </div>
          </div>

          <div className="crm-card space-y-3 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {TABS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTab(value)}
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
                    {counts[value]}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative">
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={ar.purchaseOrders.searchPlaceholder}
                className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState message={ar.common.noResults} />
          ) : (
            <>
              <div className="space-y-2.5 md:hidden">
                {filtered.map((order) => (
                  <div
                    key={order.id}
                    className="crm-card animate-card-rise space-y-2.5 rounded-xl p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/purchase-orders/${order.id}`} className="space-y-0.5">
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {order.number}
                        </p>
                        <p className="text-xs text-slate-600">
                          {supplierOf(order.supplier_company_id, order.supplier_name)}
                        </p>
                      </Link>
                      <PurchaseOrderStatusBadge status={order.status} />
                    </div>
                    <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                      <p>{formatCairoDate(order.order_date)}</p>
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatMoneyEGP(order.subtotal_minor)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="crm-card animate-card-rise hidden overflow-x-auto rounded-xl md:block">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.purchaseOrders.columns.number}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.purchaseOrders.columns.supplier}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.purchaseOrders.columns.orderDate}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.purchaseOrders.columns.expectedDate}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.purchaseOrders.columns.status}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.purchaseOrders.columns.total}
                      </th>
                      <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((order) => (
                      <tr key={order.id} className="transition-colors hover:bg-blue-50/35">
                        <td className="px-4 py-3">
                          <Link
                            to={`/purchase-orders/${order.id}`}
                            className="group flex items-center gap-2.5"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition-transform group-hover:scale-105">
                              <PurchaseOrderIcon className="h-4 w-4" />
                            </span>
                            <span className="font-semibold text-slate-900 tabular-nums group-hover:text-blue-600">
                              {order.number}
                            </span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {supplierOf(order.supplier_company_id, order.supplier_name)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatCairoDate(order.order_date)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {order.expected_date ? formatCairoDate(order.expected_date) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <PurchaseOrderStatusBadge status={order.status} />
                        </td>
                        <td className="px-4 py-3 text-xs font-bold whitespace-nowrap text-slate-900 tabular-nums">
                          {formatMoneyEGP(order.subtotal_minor)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/purchase-orders/${order.id}`}
                              className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
                            >
                              {ar.purchaseOrders.viewButton}
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
