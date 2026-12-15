import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useInvoicesQuery } from '../../features/invoices/queries';
import { displayStatus, isOverdue, todayInCairo } from '../../features/invoices/status';
import { InvoiceStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { InvoicesIcon, PlusIcon, PrintIcon, SearchIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type StatusTab = 'all' | 'draft' | 'sent' | 'paid' | 'overdue';

const TABS: StatusTab[] = ['all', 'draft', 'sent', 'paid', 'overdue'];

export function InvoicesPage() {
  const navigate = useNavigate();
  const invoicesQuery = useInvoicesQuery();
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<StatusTab>('all');

  const today = todayInCairo();
  const invoices = useMemo(() => invoicesQuery.data ?? [], [invoicesQuery.data]);

  const withStatus = useMemo(
    () => invoices.map((invoice) => ({ invoice, status: displayStatus(invoice, today) })),
    [invoices, today]
  );

  const counts = useMemo(() => {
    const base: Record<StatusTab, number> = {
      all: withStatus.length,
      draft: 0,
      sent: 0,
      paid: 0,
      overdue: 0,
    };
    for (const row of withStatus) base[row.status] += 1;
    return base;
  }, [withStatus]);

  const totals = useMemo(() => {
    let collectedMinor = 0;
    let outstandingMinor = 0;
    let overdueMinor = 0;
    for (const row of withStatus) {
      if (row.status === 'draft') continue;
      if (row.status === 'paid') {
        collectedMinor += row.invoice.total_minor;
        continue;
      }
      outstandingMinor += row.invoice.total_minor;
      if (row.status === 'overdue') overdueMinor += row.invoice.total_minor;
    }
    return { collectedMinor, outstandingMinor, overdueMinor };
  }, [withStatus]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withStatus.filter((row) => {
      if (tab !== 'all' && row.status !== tab) return false;
      if (!q) return true;
      return (
        row.invoice.number.toLowerCase().includes(q) ||
        row.invoice.buyer_name.toLowerCase().includes(q)
      );
    });
  }, [withStatus, search, tab]);

  const tabLabel: Record<StatusTab, string> = {
    all: ar.invoices.filterAll,
    draft: ar.invoices.statuses.draft,
    sent: ar.invoices.statuses.sent,
    paid: ar.invoices.statuses.paid,
    overdue: ar.invoices.statuses.overdue,
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.invoices.title}</h2>
          <p className="text-xs text-slate-500">{ar.invoices.subtitle}</p>
        </div>
        <Button onClick={() => navigate('/invoices/new')}>
          <PlusIcon />
          {ar.invoices.addButton}
        </Button>
      </div>

      {invoicesQuery.isLoading ? (
        <LoadingState />
      ) : invoicesQuery.isError ? (
        isPermissionError(invoicesQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(invoicesQuery.error)}
            onRetry={() => void invoicesQuery.refetch()}
          />
        )
      ) : invoices.length === 0 ? (
        <EmptyState
          message={ar.invoices.empty}
          actionLabel={ar.invoices.addButton}
          onAction={() => navigate('/invoices/new')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="crm-card animate-card-rise rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.invoices.kpiCount}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{counts.all}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {fillTemplate(ar.invoices.kpiCountHint, { drafts: counts.draft })}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.invoices.kpiCollected}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                <AnimatedCurrency amountMinor={totals.collectedMinor} />
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.invoices.kpiOutstanding}</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                <AnimatedCurrency amountMinor={totals.outstandingMinor} />
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-3 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.invoices.kpiOverdue}</p>
              <p className="mt-1 text-2xl font-bold text-rose-600">
                <AnimatedCurrency amountMinor={totals.overdueMinor} />
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {fillTemplate(ar.invoices.kpiOverdueHint, { count: counts.overdue })}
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
                placeholder={ar.invoices.searchPlaceholder}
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
                {filtered.map(({ invoice, status }) => (
                  <div
                    key={invoice.id}
                    className="crm-card animate-card-rise space-y-2.5 rounded-xl p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/invoices/${invoice.id}`} className="space-y-0.5">
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {invoice.number}
                        </p>
                        <p className="text-xs text-slate-600">{invoice.buyer_name || '—'}</p>
                      </Link>
                      <InvoiceStatusBadge status={status} />
                    </div>
                    <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-2">
                      <div className="text-[11px] text-slate-500">
                        <p>
                          {ar.invoices.columns.issueDate}: {formatCairoDate(invoice.issue_date)}
                        </p>
                        <p
                          className={isOverdue(invoice, today) ? 'font-semibold text-rose-600' : ''}
                        >
                          {ar.invoices.columns.dueDate}:{' '}
                          {invoice.due_date ? formatCairoDate(invoice.due_date) : '—'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoneyEGP(invoice.total_minor)}
                        </p>
                        <Link
                          to={`/invoices/${invoice.id}/print`}
                          title={ar.invoices.printButton}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                        >
                          <PrintIcon />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="crm-card animate-card-rise hidden overflow-x-auto rounded-xl md:block">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.invoices.columns.number}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.invoices.columns.buyer}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.invoices.columns.issueDate}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.invoices.columns.dueDate}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.invoices.columns.status}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.invoices.columns.total}
                      </th>
                      <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map(({ invoice, status }) => (
                      <tr key={invoice.id} className="transition-colors hover:bg-blue-50/35">
                        <td className="px-4 py-3">
                          <Link
                            to={`/invoices/${invoice.id}`}
                            className="flex items-center gap-2.5 group"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition-transform group-hover:scale-105">
                              <InvoicesIcon className="h-4 w-4" />
                            </span>
                            <span className="font-semibold text-slate-900 tabular-nums group-hover:text-blue-600">
                              {invoice.number}
                            </span>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {invoice.buyer_name || '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatCairoDate(invoice.issue_date)}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={
                              isOverdue(invoice, today)
                                ? 'font-semibold text-rose-600'
                                : 'text-slate-500'
                            }
                          >
                            {invoice.due_date ? formatCairoDate(invoice.due_date) : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <InvoiceStatusBadge status={status} />
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatMoneyEGP(invoice.total_minor)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/invoices/${invoice.id}/print`}
                              title={ar.invoices.printButton}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                            >
                              <PrintIcon />
                            </Link>
                            <Link
                              to={`/invoices/${invoice.id}`}
                              className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900"
                            >
                              {ar.invoices.viewButton}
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
