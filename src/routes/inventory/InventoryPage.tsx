import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { formatQuantity, lineTotalMinor } from '../../features/invoices/totals';
import { stockLevel } from '../../features/inventory/levels';
import { useStockItemsQuery } from '../../features/inventory/queries';
import type { StockLevel } from '../../features/inventory/types';
import { StockLevelBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { InventoryIcon, PlusIcon, SearchIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type LevelTab = 'all' | 'low' | 'out';

const TABS: LevelTab[] = ['all', 'low', 'out'];

export function InventoryPage() {
  const navigate = useNavigate();
  const itemsQuery = useStockItemsQuery();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<LevelTab>('all');

  const items = useMemo(() => itemsQuery.data ?? [], [itemsQuery.data]);

  const rows = useMemo(() => items.map((item) => ({ item, level: stockLevel(item) })), [items]);

  const counts = useMemo(() => {
    const base: Record<LevelTab, number> = { all: rows.length, low: 0, out: 0 };
    for (const row of rows) {
      if (row.level === 'low') base.low += 1;
      if (row.level === 'out') base.out += 1;
    }
    return base;
  }, [rows]);

  const stockValueMinor = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + lineTotalMinor(item.cost_price_minor, item.on_hand_milli),
        0
      ),
    [items]
  );

  const activeCount = useMemo(() => items.filter((item) => item.is_active).length, [items]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (tab !== 'all' && row.level !== tab) return false;
      if (!query) return true;
      return (
        row.item.code.toLowerCase().includes(query) ||
        row.item.name.toLowerCase().includes(query) ||
        (row.item.category ?? '').toLowerCase().includes(query)
      );
    });
  }, [rows, search, tab]);

  const tabLabel: Record<LevelTab, string> = {
    all: ar.inventory.filterAll,
    low: ar.inventory.filterLow,
    out: ar.inventory.filterOut,
  };

  const levelBadge: Record<StockLevel, string> = {
    ok: ar.inventory.statuses.ok,
    low: ar.inventory.statuses.low,
    out: ar.inventory.statuses.out,
  };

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

      {itemsQuery.isLoading ? (
        <LoadingState />
      ) : itemsQuery.isError ? (
        isPermissionError(itemsQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(itemsQuery.error)}
            onRetry={() => void itemsQuery.refetch()}
          />
        )
      ) : items.length === 0 ? (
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
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{counts.all}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {fillTemplate(ar.inventory.kpiCountHint, { active: activeCount })}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.inventory.kpiLowStock}</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
                {counts.low + counts.out}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">{ar.inventory.kpiLowStockHint}</p>
            </div>
            <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.inventory.kpiStockValue}</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                <AnimatedCurrency amountMinor={stockValueMinor} />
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
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-all cursor-pointer ${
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
                placeholder={ar.inventory.searchPlaceholder}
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
                {filtered.map(({ item, level }) => (
                  <div
                    key={item.id}
                    className="crm-card animate-card-rise space-y-2.5 rounded-xl p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/inventory/${item.id}`} className="space-y-0.5">
                        <p className="text-sm font-bold text-slate-900">{item.name}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">{item.code}</p>
                      </Link>
                      <StockLevelBadge status={level} />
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
                ))}
              </div>

              <div className="crm-card animate-card-rise hidden overflow-x-auto rounded-xl md:block">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.inventory.columns.code}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.inventory.columns.name}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.inventory.columns.category}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.inventory.columns.onHand}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.inventory.columns.cost}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.inventory.columns.sale}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.inventory.columns.status}
                      </th>
                      <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map(({ item, level }) => (
                      <tr key={item.id} className="transition-colors hover:bg-blue-50/35">
                        <td className="px-4 py-3">
                          <Link
                            to={`/inventory/${item.id}`}
                            className="flex items-center gap-2.5 group"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition-transform group-hover:scale-105">
                              <InventoryIcon className="h-4 w-4" />
                            </span>
                            <span className="font-semibold text-slate-900 tabular-nums group-hover:text-blue-600">
                              {item.code}
                            </span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {item.name}
                          {!item.is_active ? (
                            <span className="ms-1.5 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                              {ar.inventory.inactiveBadge}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{item.category ?? '—'}</td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatQuantity(item.on_hand_milli)} {item.unit}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatMoneyEGP(item.cost_price_minor)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatMoneyEGP(item.sale_price_minor)}
                        </td>
                        <td className="px-4 py-3">
                          <span title={levelBadge[level]}>
                            <StockLevelBadge status={level} />
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/inventory/${item.id}`}
                              className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
                            >
                              {ar.inventory.movementsTitle}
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
