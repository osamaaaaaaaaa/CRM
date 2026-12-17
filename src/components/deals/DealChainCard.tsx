import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import { useInvoicesQuery } from '../../features/invoices/queries';
import { displayStatus } from '../../features/invoices/status';
import { useQuotationsQuery } from '../../features/quotations/queries';
import { displayStatus as quotationDisplayStatus } from '../../features/quotations/status';
import { usePaidTotals } from '../../features/payments/queries';
import { invoiceBalance } from '../../features/payments/state';
import { InvoiceStatusBadge, QuotationStatusBadge } from '../ui/Badge';
import { InvoicesIcon, QuotationsIcon } from '../ui/Icons';

/**
 * The whole deal on one card: what was quoted, what was invoiced, what came in and what is
 * still owed. It reads the same records the quotation and invoice screens read, so the deal can
 * never tell a different story from the documents it produced.
 */
export function DealChainCard({ dealId }: { dealId: string }) {
  const quotationsQuery = useQuotationsQuery();
  const invoicesQuery = useInvoicesQuery();
  const { totals } = usePaidTotals();

  const quotations = useMemo(
    () => (quotationsQuery.data ?? []).filter((quotation) => quotation.deal_id === dealId),
    [quotationsQuery.data, dealId]
  );
  const invoices = useMemo(
    () =>
      (invoicesQuery.data ?? [])
        .filter((invoice) => invoice.deal_id === dealId)
        .map((invoice) => ({ invoice, balance: invoiceBalance(invoice, totals) })),
    [invoicesQuery.data, dealId, totals]
  );

  const invoicedMinor = invoices
    .filter(({ invoice }) => invoice.status !== 'void')
    .reduce((sum, { invoice }) => sum + invoice.total_minor, 0);
  const paidMinor = invoices
    .filter(({ invoice }) => invoice.status !== 'void')
    .reduce((sum, { balance }) => sum + balance.paidMinor, 0);
  const remainingMinor = Math.max(0, invoicedMinor - paidMinor);

  if (quotations.length === 0 && invoices.length === 0) return null;

  return (
    <div className="crm-card animate-card-rise space-y-4 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">{ar.deals.chainTitle}</h3>
        <p className="text-[11px] text-slate-400">{ar.deals.chainHint}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <p className="text-[11px] text-slate-500">{ar.deals.chainInvoiced}</p>
          <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
            {formatMoneyEGP(invoicedMinor)}
          </p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
          <p className="text-[11px] text-emerald-700">{ar.invoices.paidLabel}</p>
          <p className="mt-1 text-sm font-bold text-emerald-800 tabular-nums">
            {formatMoneyEGP(paidMinor)}
          </p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
          <p className="text-[11px] text-amber-800">{ar.invoices.remainingLabel}</p>
          <p className="mt-1 text-sm font-bold text-amber-800 tabular-nums">
            {formatMoneyEGP(remainingMinor)}
          </p>
        </div>
      </div>

      {quotations.length > 0 ? (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-700">{ar.deals.chainQuotations}</h4>
          <ul className="space-y-1.5">
            {quotations.map((quotation) => (
              <li key={quotation.id}>
                <Link
                  to={`/quotations/${quotation.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:border-blue-300 hover:text-blue-700"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <QuotationsIcon className="h-3.5 w-3.5" />
                    <span dir="ltr">{quotation.number}</span>
                  </span>
                  <span className="flex items-center gap-2 text-slate-500">
                    <span className="tabular-nums">{formatCairoDate(quotation.issue_date)}</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {formatMoneyEGP(quotation.total_minor)}
                    </span>
                    <QuotationStatusBadge status={quotationDisplayStatus(quotation)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {invoices.length > 0 ? (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-700">{ar.deals.chainInvoices}</h4>
          <ul className="space-y-1.5">
            {invoices.map(({ invoice, balance }) => (
              <li key={invoice.id}>
                <Link
                  to={`/invoices/${invoice.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:border-blue-300 hover:text-blue-700"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <InvoicesIcon className="h-3.5 w-3.5" />
                    <span dir="ltr">{invoice.number}</span>
                  </span>
                  <span className="flex items-center gap-2 text-slate-500">
                    <span className="tabular-nums">{formatMoneyEGP(invoice.total_minor)}</span>
                    {invoice.status !== 'void' && balance.remainingMinor > 0 ? (
                      <span className="tabular-nums text-amber-700">
                        {fillTemplate(ar.deals.chainRemaining, {
                          amount: formatMoneyEGP(balance.remainingMinor),
                        })}
                      </span>
                    ) : null}
                    <InvoiceStatusBadge status={displayStatus(invoice)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
