import { ar } from '../../i18n/ar';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import type { WhatsAppTarget, WhatsAppTemplateContext, WhatsAppTemplateKey } from './types';

/**
 * The four Egyptian-Arabic follow-up templates. Every body is a whole sentence
 * in `ar.ts` with named placeholders, and a body that would need a fact the
 * record does not have is never used: each template has a richer variant and a
 * plainer one, chosen by what is actually on the record. Nothing is glued
 * together from fragments.
 */

export const WHATSAPP_TEMPLATE_KEYS: WhatsAppTemplateKey[] = [
  'firstContact',
  'afterQuote',
  'reminder',
  'thanksPayment',
];

export function templateLabel(key: WhatsAppTemplateKey): string {
  return ar.whatsapp.templates[key].label;
}

/** What the record actually holds, formatted the way the rest of the app formats it. */
export function buildTemplateContext(
  target: WhatsAppTarget,
  senderCompany: string | null
): WhatsAppTemplateContext {
  const name = target.customerName.trim();
  return {
    customerName: name === '' ? ar.whatsapp.fallbackCustomerName : name,
    senderCompany: senderCompany && senderCompany.trim() !== '' ? senderCompany.trim() : null,
    amount: target.amountMinor === null ? null : formatMoneyEGP(target.amountMinor),
    invoiceNumber: target.invoiceNumber,
    dueDate: target.dueDate ? formatCairoDate(target.dueDate) : null,
  };
}

export function templateBody(key: WhatsAppTemplateKey, context: WhatsAppTemplateContext): string {
  const templates = ar.whatsapp.templates;
  const name = context.customerName;

  switch (key) {
    case 'firstContact': {
      const template = templates.firstContact;
      if (context.senderCompany) {
        return fillTemplate(template.withCompany, {
          name,
          company: context.senderCompany,
        });
      }
      return fillTemplate(template.plain, { name });
    }

    case 'afterQuote': {
      const template = templates.afterQuote;
      if (context.invoiceNumber && context.amount) {
        return fillTemplate(template.withInvoice, {
          name,
          number: context.invoiceNumber,
          amount: context.amount,
        });
      }
      if (context.amount) {
        return fillTemplate(template.withAmount, { name, amount: context.amount });
      }
      return fillTemplate(template.plain, { name });
    }

    case 'reminder': {
      const template = templates.reminder;
      if (context.invoiceNumber && context.dueDate) {
        return fillTemplate(template.withInvoice, {
          name,
          number: context.invoiceNumber,
          date: context.dueDate,
        });
      }
      if (context.dueDate) {
        return fillTemplate(template.withDue, { name, date: context.dueDate });
      }
      return fillTemplate(template.plain, { name });
    }

    case 'thanksPayment': {
      const template = templates.thanksPayment;
      if (context.amount) {
        return fillTemplate(template.withAmount, { name, amount: context.amount });
      }
      return fillTemplate(template.plain, { name });
    }
  }
}

/** The template that fits where the record stands, picked when the panel opens. */
export function defaultTemplateKey(target: WhatsAppTarget): WhatsAppTemplateKey {
  if (target.kind === 'invoice') return target.paid ? 'thanksPayment' : 'reminder';
  if (target.kind === 'deal') return 'afterQuote';
  return 'firstContact';
}
