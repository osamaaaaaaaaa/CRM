import { describe, expect, it } from 'vitest';
import { ar } from '../../i18n/ar';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { PAYMENT_TEMPLATES, buildPaymentMessage, paymentReminderSubject } from './messages';
import type { PaymentMessageContext } from './messages';

const context: PaymentMessageContext = {
  customerName: 'شركة النور للتوريدات',
  invoiceNumber: 'INV-2026-0007',
  amountMinor: 4434657,
  dueDate: '2026-11-30',
  daysLate: 15,
  sellerName: 'رَوافد',
};

const PLACEHOLDER = /\{[a-z]+\}/;

describe('buildPaymentMessage', () => {
  it('fills every placeholder in every template', () => {
    for (const templateId of PAYMENT_TEMPLATES) {
      const message = buildPaymentMessage(templateId, context);
      expect(message).not.toMatch(PLACEHOLDER);
      expect(message).toContain('شركة النور للتوريدات');
      expect(message).toContain('INV-2026-0007');
    }
  });

  it('uses the app money and date formats, not a second formatter', () => {
    const message = buildPaymentMessage('due', context);
    expect(message).toContain(formatMoneyEGP(context.amountMinor));
    expect(message).toContain(formatCairoDate(context.dueDate));
    expect(message).toContain('15');
  });

  it('falls back to a whole phrase when the invoice has no due date', () => {
    const message = buildPaymentMessage('polite', { ...context, dueDate: null });
    expect(message).toContain(ar.collections.noDueDate);
    expect(message).not.toMatch(PLACEHOLDER);
  });

  it('keeps the polite wording free of the day count, so it fits an invoice not due yet', () => {
    expect(ar.collections.templates.polite).not.toContain('{days}');
  });
});

describe('paymentReminderSubject', () => {
  it('names the invoice in the subject the chase is logged under', () => {
    expect(paymentReminderSubject('INV-2026-0007')).toContain('INV-2026-0007');
    expect(paymentReminderSubject('INV-2026-0007')).not.toMatch(PLACEHOLDER);
  });
});
