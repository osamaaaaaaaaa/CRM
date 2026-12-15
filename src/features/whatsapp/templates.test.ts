import { describe, expect, it } from 'vitest';
import { ar } from '../../i18n/ar';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import {
  buildTemplateContext,
  defaultTemplateKey,
  templateBody,
  templateLabel,
  WHATSAPP_TEMPLATE_KEYS,
} from './templates';
import type { WhatsAppTarget } from './types';

const LEAD_TARGET: WhatsAppTarget = {
  kind: 'lead',
  recordId: 'lead-1',
  recordName: 'Test Customer',
  customerName: 'Test Customer',
  amountMinor: 2_500_000,
  invoiceNumber: null,
  dueDate: '2026-12-24T10:00:00+02:00',
  paid: false,
  phones: ['01012345678'],
  leadId: 'lead-1',
  dealId: null,
  contactId: null,
  companyId: null,
};

const INVOICE_TARGET: WhatsAppTarget = {
  ...LEAD_TARGET,
  kind: 'invoice',
  recordId: 'invoice-1',
  recordName: 'INV-2026-0001',
  invoiceNumber: 'INV-2026-0001',
  dueDate: '2026-12-30',
};

describe('buildTemplateContext', () => {
  it('formats the amount and the date the way the rest of the app does', () => {
    const context = buildTemplateContext(LEAD_TARGET, 'Sender Co');
    expect(context.amount).toBe(formatMoneyEGP(2_500_000));
    expect(context.dueDate).toBe(formatCairoDate('2026-12-24T10:00:00+02:00'));
    expect(context.senderCompany).toBe('Sender Co');
    expect(context.customerName).toBe('Test Customer');
  });

  it('leaves an amount and a date the record does not have as null', () => {
    const context = buildTemplateContext(
      { ...LEAD_TARGET, amountMinor: null, dueDate: null },
      null
    );
    expect(context.amount).toBeNull();
    expect(context.dueDate).toBeNull();
    expect(context.senderCompany).toBeNull();
  });

  it('greets with a polite fallback when the record has no customer name', () => {
    const context = buildTemplateContext({ ...LEAD_TARGET, customerName: '   ' }, null);
    expect(context.customerName).toBe(ar.whatsapp.fallbackCustomerName);
  });
});

describe('templateBody', () => {
  it('offers all four follow-up templates with a label each', () => {
    expect(WHATSAPP_TEMPLATE_KEYS).toEqual([
      'firstContact',
      'afterQuote',
      'reminder',
      'thanksPayment',
    ]);
    for (const key of WHATSAPP_TEMPLATE_KEYS) {
      expect(templateLabel(key)).toBe(ar.whatsapp.templates[key].label);
    }
  });

  it('fills every placeholder and leaves no braces behind', () => {
    for (const key of WHATSAPP_TEMPLATE_KEYS) {
      const body = templateBody(key, buildTemplateContext(INVOICE_TARGET, 'Sender Co'));
      expect(body).not.toContain('{');
      expect(body).not.toContain('}');
      expect(body.length).toBeGreaterThan(20);
    }
  });

  it('names the sender company when the workspace has one', () => {
    const context = buildTemplateContext(LEAD_TARGET, 'Sender Co');
    expect(templateBody('firstContact', context)).toContain('Sender Co');
    expect(templateBody('firstContact', { ...context, senderCompany: null })).not.toContain(
      'Sender Co'
    );
  });

  it('quotes the amount on the record, and leaves it out when there is none', () => {
    const withAmount = buildTemplateContext(LEAD_TARGET, null);
    expect(templateBody('afterQuote', withAmount)).toContain(formatMoneyEGP(2_500_000));

    const withoutAmount = buildTemplateContext({ ...LEAD_TARGET, amountMinor: null }, null);
    const body = templateBody('afterQuote', withoutAmount);
    expect(body).not.toContain(formatMoneyEGP(2_500_000));
    expect(body).toBe(ar.whatsapp.templates.afterQuote.plain.replace('{name}', 'Test Customer'));
  });

  it('names the invoice number and its due date in a payment reminder', () => {
    const body = templateBody('reminder', buildTemplateContext(INVOICE_TARGET, null));
    expect(body).toContain('INV-2026-0001');
    expect(body).toContain(formatCairoDate('2026-12-30'));
  });

  it('falls back to the plain reminder when there is no date to quote', () => {
    const context = buildTemplateContext(
      { ...INVOICE_TARGET, dueDate: null, invoiceNumber: null },
      null
    );
    expect(templateBody('reminder', context)).toBe(
      ar.whatsapp.templates.reminder.plain.replace('{name}', 'Test Customer')
    );
  });

  it('thanks the customer for the amount paid', () => {
    const body = templateBody('thanksPayment', buildTemplateContext(INVOICE_TARGET, null));
    expect(body).toContain(formatMoneyEGP(2_500_000));
  });
});

describe('defaultTemplateKey', () => {
  it('picks the template that fits where the record stands', () => {
    expect(defaultTemplateKey(LEAD_TARGET)).toBe('firstContact');
    expect(defaultTemplateKey({ ...LEAD_TARGET, kind: 'deal' })).toBe('afterQuote');
    expect(defaultTemplateKey(INVOICE_TARGET)).toBe('reminder');
    expect(defaultTemplateKey({ ...INVOICE_TARGET, paid: true })).toBe('thanksPayment');
  });
});
