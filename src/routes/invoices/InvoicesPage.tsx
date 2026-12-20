import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useInvoicesPageQuery, useInvoiceTabCountsQuery } from '../../features/invoices/queries';
import { useCollectionsQuery } from '../../features/collections/queries';
import type { InvoiceListRow, InvoiceSort, InvoiceTab } from '../../features/invoices/api';
import { Pager } from '../../components/ui/table/Pager';
import { SearchField } from '../../components/ui/table/SearchField';
import { usePageClamp, useTableState } from '../../components/ui/table/useTableState';
import { displayStatus, isOverdue, todayInCairo } from '../../features/invoices/status';
import { remainingMinor } from '../../features/payments/state';
import { InvoiceStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { InvoicesIcon, PlusIcon, PrintIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type StatusTab = 'all' | 'draft' | 'sent' | 'partially_paid' | 'paid' | 'overdue' | 'void';

const TABS: StatusTab[] = ['all', 'draft', 'sent', 'partially_paid', 'paid', 'overdue', 'void'];

export function InvoicesPage() {
  const navigate = useNavigate();
  const today = todayInCairo();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('status') ?? '';
  const tab: InvoiceTab = (TABS as string[]).includes(rawTab) ? (rawTab as InvoiceTab) : 'all';

  const state = useTableState({
    defaultSort: 'issue_date',
    defaultDir: 'desc',
    filterKeys: ['status', 'company'],
  });

  const invoicesQuery = useInvoicesPageQuery({
    page: state.page,
    pageSize: state.pageSize,
    sort: state.sort as InvoiceSort,
    dir: state.dir,
    search: state.search,
    tab,
    companyId: state.filters.company || undefined,
  });
  const tabCountsQuery = useInvoiceTabCountsQuery();
  // The tiles use the same read the collections screen uses. They used to come from
  // `collections_totals`, which counts only `status = 'paid'` as collected and only
  // `status = 'sent'` as owed, so a partially-paid invoice vanished from both figures
  // while collections counted its 100,000 paid and its 185,000 left.
  const collectionsQuery = useCollectionsQuery();

  const rows = invoicesQuery.data?.rows ?? [];
  const total = invoicesQuery.data?.total ?? 0;
  const page = usePageClamp(
    state.page,
    total,
    state.pageSize,
    state.setPage,
    invoicesQuery.isSuccess
  );

  /**
   * Every figure on this screen is the database's: the tab counters are head counts, the tiles
   * come from collections_totals, and a row's balance is the sum of its own receipts, which
   * arrive with the row. Nothing here adds up the page.
   */
  const counts = tabCountsQuery.data;
  const totals = collectionsQuery.view;

  const filtered = useMemo(
    () =>
      rows.map((invoice: InvoiceListRow) => {
        const paidMinor = (invoice.payments ?? []).reduce(
          (sum, payment) => sum + payment.amount_minor,
          0
        );
        const totalMinor = Math.round(invoice.total_minor);
        return {
          invoice,
          status: displayStatus(invoice, today),
          balance: {
            paidMinor,
            remainingMinor: remainingMinor(invoice.total_minor, paidMinor),
            settled: remainingMinor(invoice.total_minor, paidMinor) === 0,
            percentPaid:
              totalMinor <= 0 ? 100 : Math.min(100, Math.round((paidMinor / totalMinor) * 100)),
          },
        };
      }),
    [rows, today]
  );

  function setTab(next: InvoiceTab) {
    const query = new URLSearchParams(params);
    if (next === 'all') query.delete('status');
    else query.set('status', next);
    query.delete('page');
    setParams(query, { replace: true });
  }

  const tabLabel: Record<StatusTab, string> = {
    all: ar.invoices.filterAll,
    draft: ar.invoices.statuses.draft,
    sent: ar.invoices.statuses.sent,
    partially_paid: ar.invoices.statuses.partially_paid,
    paid: ar.invoices.statuses.paid,
    overdue: ar.invoices.statuses.overdue,
    void: ar.invoices.statuses.void,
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
      ) : counts && counts.all === 0 ? (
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
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {counts ? counts.all : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {counts ? fillTemplate(ar.invoices.kpiCountHint, { drafts: counts.draft }) : ' '}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.invoices.kpiCollected}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {totals ? <AnimatedCurrency amountMinor={totals.collectedMinor} /> : '—'}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.invoices.kpiOutstanding}</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                {totals ? <AnimatedCurrency amountMinor={totals.outstandingMinor} /> : '—'}
              </p>
            </div>
            <div className="crm-card animate-card-rise stagger-3 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">{ar.invoices.kpiOverdue}</p>
              <p className="mt-1 text-2xl font-bold text-rose-600">
                {totals ? <AnimatedCurrency amountMinor={totals.overdueMinor} /> : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {counts ? fillTemplate(ar.invoices.kpiOverdueHint, { count: counts.overdue }) : ' '}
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
                    {counts ? counts[value] : '—'}
                  </span>
                </button>
              ))}
            </div>

            <SearchField
              value={state.searchInput}
              onChange={state.setSearchInput}
              placeholder={ar.invoices.searchPlaceholder}
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState message={ar.common.noResults} />
          ) : (
            <>
              <div className="space-y-2.5 md:hidden">
                {filtered.map(({ invoice, status, balance }) => (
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
                        <div className="text-end">
                          <p className="text-sm font-bold text-slate-900 tabular-nums">
                            {formatMoneyEGP(invoice.total_minor)}
                          </p>
                          {balance.paidMinor > 0 ? (
                            <p className="text-[11px] text-amber-700 tabular-nums">
                              {balance.remainingMinor > 0
                                ? fillTemplate(ar.invoices.paidOfTotal, {
                                    paid: formatMoneyEGP(balance.paidMinor),
                                    total: formatMoneyEGP(invoice.total_minor),
                                  })
                                : ar.invoices.paidFull}
                            </p>
                          ) : null}
                        </div>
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
                    {filtered.map(({ invoice, status, balance }) => (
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
                          {balance.paidMinor > 0 ? (
                            <p className="text-[11px] font-medium text-amber-700">
                              {balance.remainingMinor > 0
                                ? fillTemplate(ar.invoices.paidOfTotal, {
                                    paid: formatMoneyEGP(balance.paidMinor),
                                    total: formatMoneyEGP(invoice.total_minor),
                                  })
                                : ar.invoices.paidFull}
                            </p>
                          ) : null}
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
              <Pager
                page={page}
                pageSize={state.pageSize}
                total={total}
                onPage={state.setPage}
                onPageSize={state.setPageSize}
                disabled={invoicesQuery.isFetching}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
