/**
 * The Arabic payment-reminder messages a chase is sent with.
 *
 * The sentences live whole in `src/i18n/ar.ts`; this module only fills their placeholders, so a
 * translator can reorder a sentence and the money and dates keep the app's one format.
 */
import { ar } from '../../i18n/ar';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';

export type PaymentTemplateId = 'polite' | 'due' | 'final';

/** Offered for an invoice that is already late; a not-yet-due invoice gets the polite one only. */
export const PAYMENT_TEMPLATES: readonly PaymentTemplateId[] = ['polite', 'due', 'final'];

export interface PaymentMessageContext {
  customerName: string;
  invoiceNumber: string;
  amountMinor: number;
  dueDate: string | null;
  daysLate: number;
  sellerName: string;
}

export function buildPaymentMessage(
  templateId: PaymentTemplateId,
  context: PaymentMessageContext
): string {
  return fillTemplate(ar.collections.templates[templateId], {
    name: context.customerName,
    number: context.invoiceNumber,
    amount: formatMoneyEGP(context.amountMinor),
    due: context.dueDate ? formatCairoDate(context.dueDate) : ar.collections.noDueDate,
    days: context.daysLate,
    seller: context.sellerName,
  });
}

/** The subject the chase is logged under in the customer's activity history. */
export function paymentReminderSubject(invoiceNumber: string): string {
  return fillTemplate(ar.collections.logSubject, { number: invoiceNumber });
}
