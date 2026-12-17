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
 * "Overdue" is derived, never stored: an invoice that has been sent and whose due date is
 * before today in Cairo is late, whether or not part of it has been paid. Storing it would
 * need a job to flip statuses and would leave the database disagreeing with the calendar.
 */
export function isOverdue(
  invoice: Pick<Invoice, 'status' | 'due_date'>,
  today: string = todayInCairo()
): boolean {
  if (invoice.status !== 'sent' && invoice.status !== 'partially_paid') return false;
  if (!invoice.due_date) return false;
  return invoice.due_date < today;
}

/**
 * The word the screen shows. "Paid" and "partially paid" are the database's own words, derived
 * there from the recorded payments; "overdue" and "expired" are the only two the calendar adds.
 */
export function displayStatus(
  invoice: Pick<Invoice, 'status' | 'due_date'>,
  today: string = todayInCairo()
): InvoiceDisplayStatus {
  switch (invoice.status) {
    case 'void':
      return 'void';
    case 'paid':
      return 'paid';
    case 'partially_paid':
      return 'partially_paid';
    case 'sent':
      return isOverdue(invoice, today) ? 'overdue' : 'sent';
    default:
      return 'draft';
  }
}

/** A draft is the only invoice whose paper can still be rewritten. */
export function isEditable(invoice: Pick<Invoice, 'status'>): boolean {
  return invoice.status === 'draft';
}

/** Sending is the move that locks the paper and puts the invoice in front of the customer. */
export function canSend(invoice: Pick<Invoice, 'status'>): boolean {
  return invoice.status === 'draft';
}

/** A receipt can be recorded on anything the customer has been given and still owes. */
export function canRecordPayment(invoice: Pick<Invoice, 'status'>): boolean {
  return invoice.status === 'sent' || invoice.status === 'partially_paid';
}

/** A sent invoice with no money against it can go back to draft for a correction. */
export function canBackToDraft(invoice: Pick<Invoice, 'status'>): boolean {
  return invoice.status === 'sent';
}

/** Cancelling is always possible until it is done; the database refuses one with payments. */
export function canVoid(invoice: Pick<Invoice, 'status'>): boolean {
  return invoice.status !== 'void';
}

export function isVoid(invoice: Pick<Invoice, 'status'>): boolean {
  return invoice.status === 'void';
}
