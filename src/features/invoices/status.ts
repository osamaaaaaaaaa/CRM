import type { Invoice, InvoiceDisplayStatus } from './types';

const cairoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today in Cairo as `yyyy-mm-dd`, the same shape the database stores for a date column. */
export function todayInCairo(now: Date = new Date()): string {
  return cairoDateFormatter.format(now);
}

/**
 * "Overdue" is derived, never stored: an invoice is overdue when it has been sent and its
 * due date is before today in Cairo. Storing it would need a job to flip statuses and
 * would leave the database disagreeing with the calendar.
 */
export function isOverdue(
  invoice: Pick<Invoice, 'status' | 'due_date'>,
  today: string = todayInCairo()
): boolean {
  if (invoice.status !== 'sent') return false;
  if (!invoice.due_date) return false;
  return invoice.due_date < today;
}

export function displayStatus(
  invoice: Pick<Invoice, 'status' | 'due_date'>,
  today: string = todayInCairo()
): InvoiceDisplayStatus {
  if (isOverdue(invoice, today)) return 'overdue';
  if (invoice.status === 'sent' || invoice.status === 'paid') return invoice.status;
  return 'draft';
}

export function isEditable(invoice: Pick<Invoice, 'status'>): boolean {
  return invoice.status === 'draft';
}
