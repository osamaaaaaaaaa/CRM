import { Link, useNavigate, useParams } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { useQuotationLinesQuery, useQuotationQuery } from '../../features/quotations/queries';
import { displayStatus } from '../../features/quotations/status';
import { formatQuantity } from '../../features/invoices/totals';
import { Button } from '../../components/ui/Button';
import { ArrowBackIcon, PrintIcon } from '../../components/ui/Icons';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function QuotationPrintPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const quotationQuery = useQuotationQuery(id);
  const linesQuery = useQuotationLinesQuery(id);

  if (quotationQuery.isLoading || linesQuery.isLoading) return <LoadingState />;
  if (quotationQuery.isError) {
    if (isPermissionError(quotationQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(quotationQuery.error)}
        onRetry={() => void quotationQuery.refetch()}
      />
    );
  }
  if (!quotationQuery.data) return <NoPermissionState />;

  const quotation = quotationQuery.data;
  const lines = linesQuery.data ?? [];
  const status = displayStatus(quotation);

  return (
    <section className="mx-auto max-w-4xl space-y-4 p-4 print:max-w-none print:p-0">
      <div className="print-hidden flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(`/quotations/${quotation.id}`)}
        >
          <ArrowBackIcon />
          {ar.quotations.print.backButton}
        </Button>
        <div className="flex items-center gap-2">
          <Link
            to={`/quotations/${quotation.id}/edit`}
            className="text-xs text-slate-500 hover:text-blue-600"
          >
            {ar.common.edit}
          </Link>
          <Button size="sm" onClick={() => window.print()}>
            <PrintIcon />
            {ar.quotations.print.printButton}
          </Button>
        </div>
      </div>

      <article className="print-sheet mx-auto w-full max-w-[210mm] space-y-6 rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1">
            <p className="text-base font-bold text-slate-900">
              {quotation.seller_name || ar.quotations.sellerTitle}
            </p>
            {quotation.seller_tax_number ? (
              <p className="text-xs text-slate-500">
                {ar.quotations.print.taxNumber}:{' '}
                <span className="tabular-nums" dir="ltr">
                  {quotation.seller_tax_number}
                </span>
              </p>
            ) : null}
            {quotation.seller_address ? (
              <p className="max-w-xs text-xs text-slate-500">{quotation.seller_address}</p>
            ) : null}
          </div>

          <div className="text-end">
            <p className="text-lg font-bold text-blue-700">{ar.quotations.print.documentTitle}</p>
            <p className="text-sm font-semibold text-slate-800 tabular-nums">{quotation.number}</p>
            <p className="mt-1 text-[11px] text-slate-500">{ar.quotations.statuses[status]}</p>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-[11px] text-slate-400">{ar.quotations.print.numberLabel}</p>
            <p className="text-xs font-semibold text-slate-800 tabular-nums">{quotation.number}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">{ar.quotations.print.issueDateLabel}</p>
            <p className="text-xs font-semibold text-slate-800">
              {formatCairoDate(quotation.issue_date)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">{ar.quotations.print.validUntilLabel}</p>
            <p className="text-xs font-semibold text-slate-800">
              {quotation.valid_until ? formatCairoDate(quotation.valid_until) : '—'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <p className="text-[11px] font-semibold text-slate-400">{ar.quotations.print.to}</p>
          <p className="mt-0.5 text-sm font-bold text-slate-900">{quotation.buyer_name || '—'}</p>
          {quotation.buyer_tax_number ? (
            <p className="text-xs text-slate-600">
              {ar.quotations.print.taxNumber}:{' '}
              <span className="tabular-nums" dir="ltr">
                {quotation.buyer_tax_number}
              </span>
            </p>
          ) : null}
          {quotation.buyer_address ? (
            <p className="text-xs text-slate-600">{quotation.buyer_address}</p>
          ) : null}
        </div>

        <table className="w-full text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.quotations.print.tableDescription}
              </th>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.quotations.print.tableQuantity}
              </th>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.quotations.print.tableUnitPrice}
              </th>
              <th className="px-3 py-2 font-semibold text-start">
                {ar.quotations.print.tableLineTotal}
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
              <dt className="text-slate-500">{ar.quotations.print.subtotal}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(quotation.subtotal_minor)}
              </dd>
            </div>
            {quotation.discount_minor > 0 ? (
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">{ar.quotations.print.discount}</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {formatMoneyEGP(quotation.discount_minor)}
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{ar.quotations.print.vat}</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {formatMoneyEGP(quotation.vat_minor)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-300 pt-1.5">
              <dt className="text-sm font-bold text-slate-900">{ar.quotations.print.total}</dt>
              <dd className="text-sm font-bold text-blue-700 tabular-nums">
                {formatMoneyEGP(quotation.total_minor)}
              </dd>
            </div>
          </dl>
        </div>

        {quotation.notes ? (
          <div className="border-t border-slate-200 pt-3">
            <p className="text-[11px] font-semibold text-slate-400">{ar.quotations.print.notes}</p>
            <p className="whitespace-pre-wrap text-xs text-slate-600">{quotation.notes}</p>
          </div>
        ) : null}

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-400">
          <span>{ar.quotations.print.thanks}</span>
          <span>{ar.quotations.print.currencyNote}</span>
        </footer>

        <p className="text-[11px] text-slate-400">{ar.quotations.print.termsNote}</p>
      </article>
    </section>
  );
}
