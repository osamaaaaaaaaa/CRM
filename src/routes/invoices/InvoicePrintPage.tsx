import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { useInvoiceLinesQuery, useInvoiceQuery } from '../../features/invoices/queries';
import { displayStatus } from '../../features/invoices/status';
import { formatQuantity } from '../../features/invoices/totals';
import { Button } from '../../components/ui/Button';
import { ArrowBackIcon, PrintIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function InvoicePrintPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const invoiceQuery = useInvoiceQuery(id);
  const linesQuery = useInvoiceLinesQuery(id);

  if (invoiceQuery.isLoading || linesQuery.isLoading) return <LoadingState />;
  if (invoiceQuery.isError) {
    if (isPermissionError(invoiceQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(invoiceQuery.error)}
        onRetry={() => void invoiceQuery.refetch()}
      />
    );
  }
  if (!invoiceQuery.data) return <NoPermissionState />;

  const invoice = invoiceQuery.data;
  const lines = linesQuery.data ?? [];
  const status = displayStatus(invoice);

  return (
    <section className="mx-auto max-w-4xl space-y-4 p-4 print:max-w-none print:p-0">
      <div className="print-hidden flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={() => navigate(`/invoices/${invoice.id}`)}>
          <ArrowBackIcon />
          {ar.invoices.print.backButton}
        </Button>
        <div className="flex items-center gap-2">
          <Link
            to={`/invoices/${invoice.id}/edit`}
            className="text-xs text-slate-500 hover:text-blue-600"
          >
            {ar.common.edit}
          </Link>
          <Button size="sm" onClick={() => window.print()}>
            <PrintIcon />
            {ar.invoices.print.printButton}
          </Button>
        </div>
      </div>

      <article className="print-sheet mx-auto w-full max-w-[210mm] space-y-6 rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <p className="text-base font-bold text-slate-900">
              {invoice.seller_name || ar.invoices.sellerTitle}
            </p>
            {invoice.seller_tax_number ? (
              <p className="text-xs text-slate-500">
                {ar.invoices.print.taxNumber}:{' '}
                <span className="tabular-nums" dir="ltr">
                  {invoice.seller_tax_number}
                </span>
              </p>
            ) : null}
            {invoice.seller_address ? (
              <p className="max-w-xs text-xs text-slate-500">{invoice.seller_address}</p>
            ) : null}
          </div>

          <div className="text-end">
            <p className="text-lg font-bold text-blue-700">{ar.invoices.print.documentTitle}</p>
            <p className="text-sm font-semibold text-slate-800 tabular-nums">{invoice.number}</p>
            <p className="mt-1 text-[11px] text-slate-500">{ar.invoices.statuses[status]}</p>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-[11px] text-slate-400">{ar.invoices.print.numberLabel}</p>
            {invoice.quotation_id ? (
              <p className="text-[11px] text-slate-500">{ar.invoices.print.fromQuotation}</p>
            ) : null}
            <p className="text-xs font-semibold text-slate-800 tabular-nums">{invoice.number}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">{ar.invoices.print.issueDateLabel}</p>
            <p className="text-xs font-semibold text-slate-800">
              {formatCairoDate(invoice.issue_date)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">{ar.invoices.print.dueDateLabel}</p>
            <p className="text-xs font-semibold text-slate-800">
              {invoice.due_date ? formatCairoDate(invoice.due_date) : '—'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <p className="text-[11px] font-semibold text-slate-400">{ar.invoices.print.to}</p>
          <p className="mt-0.5 text-sm font-bold text-slate-900">{invoice.buyer_name || '—'}</p>
          {invoice.buyer_tax_number ? (
            <p className="text-xs text-slate-600">
              {ar.invoices.print.taxNumber}:{' '}
              <span className="tabular-nums" dir="ltr">
                {invoice.buyer_tax_number}
              </span>
            </p>
          ) : null}
          {invoice.buyer_address ? (
            <p className="text-xs text-slate-600">{invoice.buyer_address}</p>
          ) : null}
        </div>

        <table className="w-full text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.invoices.print.tableDescription}
              </th>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.invoices.print.tableQuantity}
              </th>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.invoices.print.tableUnitPrice}
              </th>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.invoices.print.tableLineTotal}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((line) => (
              <tr key={line.id}>
                <td className="px-3 py-2 text-slate-800">{line.description}</td>
                <td className="px-3 py-2 text-xs text-slate-600 tabular-nums">
                  {formatQuantity(line.quantity_milli)}
                </td>
                <td className="px-3 py-2 text-xs text-slate-600 tabular-nums">
                  {formatMoneyEGP(line.unit_price_minor)}
                </td>
                <td className="px-3 py-2 text-xs font-semibold text-slate-900 tabular-nums">
                  {formatMoneyEGP(line.line_total_minor)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-start">
          <dl className="w-full max-w-xs space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{ar.invoices.print.subtotal}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.subtotal_minor)}
              </dd>
            </div>
            {invoice.discount_minor > 0 ? (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{ar.invoices.print.discount}</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(invoice.discount_minor)}
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{ar.invoices.print.vat}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(invoice.vat_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-300 pt-1.5">
              <dt className="text-sm font-bold text-slate-900">{ar.invoices.print.total}</dt>
              <dd className="text-sm font-bold text-blue-700 tabular-nums">
                {formatMoneyEGP(invoice.total_minor)}
              </dd>
            </div>
          </dl>
        </div>

        {invoice.notes ? (
          <div className="border-t border-slate-200 pt-3">
            <p className="text-[11px] font-semibold text-slate-400">{ar.invoices.print.notes}</p>
            <p className="whitespace-pre-wrap text-xs text-slate-600">{invoice.notes}</p>
          </div>
        ) : null}

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-400">
          <span>{ar.invoices.print.thanks}</span>
          <span>{ar.invoices.print.currencyNote}</span>
        </footer>
      </article>
    </section>
  );
}
