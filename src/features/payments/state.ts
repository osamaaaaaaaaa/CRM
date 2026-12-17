/**
 * What is paid on an invoice, and what is left.
 *
 * The payments are the record: the invoice's status column is derived from them in the
 * database, so a screen never has to guess whether an invoice is settled. Everything here is
 * arithmetic over those rows, kept apart from the components so it has a unit test.
 */
import type { InvoicePayment } from './types';

/** Invoice id -> the sum of its recorded payments, in piastres. */
export function paidByInvoice(payments: readonly InvoicePayment[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const payment of payments) {
    totals.set(payment.invoice_id, (totals.get(payment.invoice_id) ?? 0) + payment.amount_minor);
  }
  return totals;
}

export function paidMinorFor(totals: Map<string, number>, invoiceId: string): number {
  return totals.get(invoiceId) ?? 0;
}

/** Never negative: an over-payment cannot be written, so a negative remainder would be a bug. */
export function remainingMinor(totalMinor: number, paidMinor: number): number {
  return Math.max(0, Math.round(totalMinor) - Math.round(paidMinor));
}

export interface InvoiceBalance {
  paidMinor: number;
  remainingMinor: number;
  /** True when the payments cover the total. */
  settled: boolean;
  /** 0 to 100, for the bar. A zero-total invoice reads as settled. */
  percentPaid: number;
}

export function invoiceBalance(
  invoice: { id: string; total_minor: number },
  totals: Map<string, number>
): InvoiceBalance {
  const paid = paidMinorFor(totals, invoice.id);
  const remaining = remainingMinor(invoice.total_minor, paid);
  const total = Math.round(invoice.total_minor);
  const percentPaid = total <= 0 ? 100 : Math.min(100, Math.round((paid / total) * 100));
  return { paidMinor: paid, remainingMinor: remaining, settled: remaining === 0, percentPaid };
}

/** The receipts of one invoice, oldest first: the order a ledger reads in. */
export function paymentsForInvoice(
  payments: readonly InvoicePayment[],
  invoiceId: string
): InvoicePayment[] {
  return payments
    .filter((payment) => payment.invoice_id === invoiceId)
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.created_at.localeCompare(b.created_at));
}
