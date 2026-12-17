import { todayInCairo } from '../invoices/status';
import type { Quotation, QuotationDisplayStatus } from './types';

/**
 * "Expired" is derived, never stored: a quotation that was sent and whose validity date
 * has passed is expired. Storing it would need a job to flip statuses and would leave the
 * database disagreeing with the calendar, the same reason "overdue" is derived for an
 * invoice. A draft has no validity date yet, so it never expires.
 */
export function isExpired(
  quotation: Pick<Quotation, 'status' | 'valid_until'>,
  today: string = todayInCairo()
): boolean {
  if (quotation.status !== 'sent') return false;
  if (!quotation.valid_until) return false;
  return quotation.valid_until < today;
}

export function displayStatus(
  quotation: Pick<Quotation, 'status' | 'valid_until'>,
  today: string = todayInCairo()
): QuotationDisplayStatus {
  if (isExpired(quotation, today)) return 'expired';
  switch (quotation.status) {
    case 'sent':
    case 'accepted':
    case 'rejected':
      return quotation.status;
    default:
      return 'draft';
  }
}

/** A quotation can be edited while it is a draft. A converted one is closed. */
export function isEditable(quotation: Pick<Quotation, 'status' | 'invoice_id'>): boolean {
  return quotation.status === 'draft' && quotation.invoice_id === null;
}

/**
 * A quotation becomes one invoice, and converting it is the moment the customer said yes: a
 * draft or a sent quotation is converted too, and the conversion records the acceptance. A
 * rejected one has to be re-sent first, and a converted one never converts again.
 */
export function canConvert(quotation: Pick<Quotation, 'status' | 'invoice_id'>): boolean {
  return quotation.invoice_id === null && quotation.status !== 'rejected';
}

export function isConverted(quotation: Pick<Quotation, 'invoice_id'>): boolean {
  return quotation.invoice_id !== null;
}

/**
 * The status buttons the detail screen offers for a given state. Keeping the allowed moves
 * in one pure function means the screen cannot offer a move the database will refuse, and
 * the rule has a unit test instead of being read out of JSX.
 */
export function allowedStatusMoves(
  quotation: Pick<Quotation, 'status' | 'invoice_id'>
): Array<'sent' | 'accepted' | 'rejected' | 'draft'> {
  if (quotation.invoice_id !== null) return [];
  switch (quotation.status) {
    case 'draft':
      return ['sent'];
    case 'sent':
      return ['accepted', 'rejected', 'draft'];
    case 'accepted':
      return ['rejected'];
    case 'rejected':
      return ['sent'];
    default:
      return [];
  }
}
