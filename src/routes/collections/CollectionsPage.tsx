import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useCollectionsQuery } from '../../features/collections/queries';
import type { AgingBucket } from '../../features/collections/aging';
import { InvoiceStatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import {
  CheckIcon,
  CollectionsIcon,
  InvoicesIcon,
  SearchIcon,
  WhatsAppIcon,
} from '../../components/ui/Icons';
import { PaymentReminderDialog } from '../../components/collections/PaymentReminderDialog';
import { PaymentDialog } from '../../components/invoices/PaymentDialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type BucketFilter = 'all' | AgingBucket;

export function CollectionsPage() {
  const navigate = useNavigate();
  const { invoicesQuery, view, reconciliation, contactsByInvoice } = useCollectionsQuery();

  const [bucket, setBucket] = useState<BucketFilter>('all');
  const [search, setSearch] = useState('');
  const [reminderId, setReminderId] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);

  const query = search.trim().toLowerCase();
  const matches = useMemo(
    () => (name: string, number: string) =>
      !query || name.toLowerCase().includes(query) || number.toLowerCase().includes(query),
    [query]
  );

  const rows = useMemo(
    () =>
      view.rows
        .filter((row) => bucket === 'all' || row.bucket === bucket)
        .filter((row) => matches(row.invoice.buyer_name, row.invoice.number))
        .sort(
          (a, b) =>
            b.daysLate - a.daysLate ||
            (a.invoice.due_date ?? '9999-12-31').localeCompare(b.invoice.due_date ?? '9999-12-31')
        ),
    [view.rows, bucket, matches]
  );

  const customers = useMemo(
    () =>
      view.customers.filter(
        (customer) =>
          !query ||
          customer.name.toLowerCase().includes(query) ||
          view.rows.some(
            (row) =>
              row.invoice.buyer_name.trim().toLowerCase() === customer.key &&
              row.invoice.number.toLowerCase().includes(query)
          )
      ),
    [view.customers, view.rows, query]
  );

  const bucketLabel: Record<AgingBucket, string> = ar.collections.buckets;

  const reminderRow = reminderId
    ? (view.rows.find((row) => row.invoice.id === reminderId) ?? null)
    : null;
  const reminderContact = reminderId ? contactsByInvoice.get(reminderId) : undefined;

  // Recording a receipt is the same dialog the invoice screen uses, on the row's own balance.
  const paymentRow = paymentId
    ? (view.rows.find((row) => row.invoice.id === paymentId) ?? null)
    : null;

  const headerBlock = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.collections.title}</h2>
        <p className="text-xs text-slate-500">{ar.collections.subtitle}</p>
      </div>
      <Link
        to="/invoices"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
      >
        <InvoicesIcon className="h-3.5 w-3.5" />
        {ar.collections.openInvoicesButton}
      </Link>
    </div>
  );

  if (invoicesQuery.isLoading) {
    return (
      <section className="space-y-5">
        {headerBlock}
        <LoadingState />
      </section>
    );
  }
  if (invoicesQuery.isError) {
    return (
      <section className="space-y-5">
        {headerBlock}
        {isPermissionError(invoicesQuery.error) ? (
          <NoPermissionState />
        ) : (
          <ErrorState
            message={mapErrorToArabic(invoicesQuery.error)}
            onRetry={() => void invoicesQuery.refetch()}
          />
        )}
      </section>
    );
  }

  if (invoicesQuery.data && invoicesQuery.data.length === 0) {
    return (
      <section className="space-y-5">
        {headerBlock}
        <EmptyState
          message={ar.collections.empty}
          actionLabel={ar.collections.newInvoiceButton}
          onAction={() => navigate('/invoices/new')}
        />
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {headerBlock}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="crm-card animate-card-rise rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{ar.collections.kpiOutstanding}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            <AnimatedCurrency amountMinor={view.outstandingMinor} />
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {fillTemplate(ar.collections.kpiOutstandingHint, { count: view.rows.length })}
          </p>
        </div>
        <div className="crm-card animate-card-rise stagger-1 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{ar.collections.kpiOverdue}</p>
          <p className="mt-1 text-2xl font-bold text-rose-600">
            <AnimatedCurrency amountMinor={view.overdueMinor} />
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {fillTemplate(ar.collections.kpiOverdueHint, {
              count: view.buckets
                .filter((total) => total.bucket !== 'not_due')
                .reduce((sum, total) => sum + total.count, 0),
            })}
          </p>
        </div>
        <div className="crm-card animate-card-rise stagger-2 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{ar.collections.kpiCollected}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            <AnimatedCurrency amountMinor={view.collectedMinor} />
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {fillTemplate(ar.collections.kpiCollectedHint, { count: view.paidCount })}
          </p>
        </div>
        <div className="crm-card animate-card-rise stagger-3 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">{ar.collections.kpiCustomers}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {view.customers.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {fillTemplate(ar.collections.kpiCustomersHint, { count: view.rows.length })}
          </p>
        </div>
      </div>

      <p
        className={`text-[11px] ${
          reconciliation.ok ? 'text-slate-400' : 'font-medium text-rose-600'
        }`}
      >
        {reconciliation.ok
          ? fillTemplate(ar.collections.reconciled, { count: reconciliation.countedCount })
          : ar.collections.reconcileFailed}
      </p>

      <div className="crm-card space-y-3 rounded-xl p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-700">{ar.collections.bucketsTitle}</p>
          <button
            type="button"
            onClick={() => setBucket('all')}
            className={`inline-flex h-7 items-center rounded-md border px-2.5 text-xs transition-all cursor-pointer ${
              bucket === 'all'
                ? 'border-blue-600 bg-blue-600 font-semibold text-white shadow-xs shadow-blue-600/20'
                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
            }`}
          >
            {ar.collections.filterAll}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {view.buckets.map((total) => {
            const active = bucket === total.bucket;
            return (
              <button
                key={total.bucket}
                type="button"
                onClick={() => setBucket(active ? 'all' : total.bucket)}
                className={`rounded-lg border p-3 text-start transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:border-blue-300'
                }`}
              >
                <p className="text-[11px] font-medium text-slate-500">
                  {bucketLabel[total.bucket]}
                </p>
                <p
                  className={`mt-1 text-base font-bold tabular-nums ${
                    total.bucket === 'not_due' ? 'text-slate-900' : 'text-rose-600'
                  }`}
                >
                  {formatMoneyEGP(total.amountMinor)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">{total.count}</p>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={ar.collections.searchPlaceholder}
            className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
          <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
        </div>
      </div>

      {view.outstandingMinor === 0 ? (
        <div className="crm-card animate-card-rise flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-xl p-8 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-600">
            <CollectionsIcon className="h-5 w-5" />
          </span>
          <p className="text-sm text-slate-600">{ar.collections.allSettled}</p>
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">{ar.collections.customersTitle}</h3>

            {customers.length === 0 ? (
              <EmptyState message={ar.collections.customersEmpty} />
            ) : (
              <>
                <div className="space-y-2.5 md:hidden">
                  {customers.map((customer) => (
                    <div
                      key={customer.key}
                      className="crm-card animate-card-rise space-y-2 rounded-xl p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {customer.name || ar.collections.unknownCustomer}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {fillTemplate(ar.collections.customerInvoiceCount, {
                              count: customer.invoiceCount,
                            })}
                          </p>
                        </div>
                        <p className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatMoneyEGP(customer.outstandingMinor)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                        <span>
                          {ar.collections.columns.daysLate}:{' '}
                          <span
                            className={
                              customer.maxDaysLate > 0
                                ? 'font-semibold text-rose-600'
                                : 'text-slate-500'
                            }
                          >
                            {customer.maxDaysLate > 0
                              ? fillTemplate(ar.collections.daysLateValue, {
                                  days: customer.maxDaysLate,
                                })
                              : ar.collections.notLate}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setReminderId(customer.chaseInvoiceId)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700 cursor-pointer"
                        >
                          <WhatsAppIcon className="h-3.5 w-3.5" />
                          {ar.collections.remindButton}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="crm-card animate-card-rise hidden overflow-x-auto rounded-xl md:block">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold text-start">
                          {ar.collections.columns.customer}
                        </th>
                        <th className="px-4 py-3 font-semibold text-start">
                          {ar.collections.columns.invoices}
                        </th>
                        <th className="px-4 py-3 font-semibold text-start">
                          {ar.collections.columns.oldestDue}
                        </th>
                        <th className="px-4 py-3 font-semibold text-start">
                          {ar.collections.columns.daysLate}
                        </th>
                        <th className="px-4 py-3 font-semibold text-start">
                          {ar.collections.columns.outstanding}
                        </th>
                        <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customers.map((customer) => (
                        <tr key={customer.key} className="transition-colors hover:bg-blue-50/35">
                          <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                            {customer.name || ar.collections.unknownCustomer}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                            {customer.invoiceCount}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {customer.oldestDueDate
                              ? formatCairoDate(customer.oldestDueDate)
                              : ar.collections.noDueDateShort}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">
                            <span
                              className={
                                customer.maxDaysLate > 0
                                  ? 'font-semibold text-rose-600'
                                  : 'text-slate-500'
                              }
                            >
                              {customer.maxDaysLate > 0
                                ? fillTemplate(ar.collections.daysLateValue, {
                                    days: customer.maxDaysLate,
                                  })
                                : ar.collections.notLate}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatMoneyEGP(customer.outstandingMinor)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end">
                              <button
                                type="button"
                                onClick={() => setReminderId(customer.chaseInvoiceId)}
                                title={ar.collections.remindAria}
                                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700 cursor-pointer"
                              >
                                <WhatsAppIcon className="h-3.5 w-3.5" />
                                {ar.collections.remindButton}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">{ar.collections.invoicesTitle}</h3>

            {rows.length === 0 ? (
              <EmptyState message={ar.collections.invoicesEmpty} />
            ) : (
              <>
                <div className="space-y-2.5 md:hidden">
                  {rows.map((row) => {
                    return (
                      <div
                        key={row.invoice.id}
                        className="crm-card animate-card-rise space-y-2.5 rounded-xl p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link to={`/invoices/${row.invoice.id}`} className="space-y-0.5">
                            <p className="text-sm font-bold text-slate-900 tabular-nums">
                              {row.invoice.number}
                            </p>
                            <p className="text-xs text-slate-600">
                              {row.invoice.buyer_name || ar.collections.unknownCustomer}
                            </p>
                          </Link>
                          <InvoiceStatusBadge status={row.status} />
                        </div>
                        <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-2">
                          <div className="text-[11px] text-slate-500">
                            <p>
                              {ar.invoices.columns.dueDate}:{' '}
                              {row.invoice.due_date
                                ? formatCairoDate(row.invoice.due_date)
                                : ar.collections.noDueDateShort}
                            </p>
                            <p
                              className={
                                row.daysLate > 0 ? 'font-semibold text-rose-600' : 'text-slate-500'
                              }
                            >
                              {row.daysLate > 0
                                ? fillTemplate(ar.collections.daysLateValue, { days: row.daysLate })
                                : ar.collections.notLate}
                            </p>
                          </div>
                          <div className="text-end">
                            <p className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatMoneyEGP(row.remainingMinor)}
                            </p>
                            {row.paidMinor > 0 ? (
                              <p className="text-[11px] text-emerald-700 tabular-nums">
                                {fillTemplate(ar.collections.paidOfTotal, {
                                  paid: formatMoneyEGP(row.paidMinor),
                                  total: formatMoneyEGP(row.invoice.total_minor),
                                })}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setReminderId(row.invoice.id)}
                          >
                            <WhatsAppIcon />
                            {ar.collections.remindButton}
                          </Button>
                          <Button size="sm" onClick={() => setPaymentId(row.invoice.id)}>
                            <CheckIcon />
                            {ar.collections.markPaidButton}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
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
                          {ar.invoices.columns.dueDate}
                        </th>
                        <th className="px-4 py-3 font-semibold text-start">
                          {ar.collections.columns.daysLate}
                        </th>
                        <th className="px-4 py-3 font-semibold text-start">
                          {ar.collections.columns.outstanding}
                        </th>
                        <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map((row) => (
                        <tr key={row.invoice.id} className="transition-colors hover:bg-blue-50/35">
                          <td className="px-4 py-3">
                            <Link
                              to={`/invoices/${row.invoice.id}`}
                              className="flex items-center gap-2.5 group"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600 transition-transform group-hover:scale-105">
                                <InvoicesIcon className="h-4 w-4" />
                              </span>
                              <span className="font-semibold text-slate-900 tabular-nums group-hover:text-blue-600">
                                {row.invoice.number}
                              </span>
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-700">
                            {row.invoice.buyer_name || ar.collections.unknownCustomer}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {row.invoice.due_date
                              ? formatCairoDate(row.invoice.due_date)
                              : ar.collections.noDueDateShort}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">
                            <span
                              className={
                                row.daysLate > 0 ? 'font-semibold text-rose-600' : 'text-slate-500'
                              }
                            >
                              {row.daysLate > 0
                                ? fillTemplate(ar.collections.daysLateValue, { days: row.daysLate })
                                : ar.collections.notLate}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatMoneyEGP(row.remainingMinor)}
                            {row.paidMinor > 0 ? (
                              <p className="text-[11px] font-medium text-emerald-700">
                                {fillTemplate(ar.collections.paidOfTotal, {
                                  paid: formatMoneyEGP(row.paidMinor),
                                  total: formatMoneyEGP(row.invoice.total_minor),
                                })}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setReminderId(row.invoice.id)}
                              >
                                <WhatsAppIcon />
                                {ar.collections.remindButton}
                              </Button>
                              <Button size="sm" onClick={() => setPaymentId(row.invoice.id)}>
                                <CheckIcon />
                                {ar.collections.markPaidButton}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {paymentRow ? (
        <PaymentDialog
          invoice={paymentRow.invoice}
          remainingMinor={paymentRow.remainingMinor}
          onClose={() => setPaymentId(null)}
        />
      ) : null}

      {reminderRow ? (
        <PaymentReminderDialog
          invoice={reminderRow.invoice}
          customerName={reminderContact?.name ?? reminderRow.invoice.buyer_name}
          phone={reminderContact?.phone ?? null}
          onClose={() => setReminderId(null)}
        />
      ) : null}
    </section>
  );
}
