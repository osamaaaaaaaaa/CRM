/**
 * Finding the number to chase on, and the click-to-chat link for it.
 *
 * The invoice itself carries no phone, so the number comes from the contact it was billed to
 * and falls back to the company's. `normalizePhone` is the same normaliser the leads importer
 * uses, so an Egyptian `01…` number becomes `+20…` and the link is the international shape
 * WhatsApp expects. No Meta account and no API are involved: this is a `wa.me` link.
 */
import { normalizePhone } from '../../lib/normalize';
import type { Company } from '../companies/types';
import type { Contact } from '../contacts/types';
import type { Invoice } from '../invoices/types';

export interface InvoiceContact {
  name: string;
  phone: string | null;
}

export function resolveInvoiceContact(
  invoice: Pick<Invoice, 'buyer_name' | 'contact_id' | 'company_id'>,
  contacts: readonly Contact[],
  companies: readonly Company[]
): InvoiceContact {
  const contact = invoice.contact_id
    ? contacts.find((candidate) => candidate.id === invoice.contact_id)
    : undefined;
  const company = invoice.company_id
    ? companies.find((candidate) => candidate.id === invoice.company_id)
    : undefined;

  const phone =
    normalizePhone(contact?.whatsapp) ??
    normalizePhone(contact?.phone) ??
    normalizePhone(company?.phone);

  return { name: invoice.buyer_name.trim(), phone };
}

/** `https://wa.me/20…?text=…`, or null when there is no number a link could be built from. */
export function whatsAppLink(phone: string | null | undefined, message: string): string | null {
  const normalised = normalizePhone(phone);
  if (!normalised) return null;
  const digits = normalised.replace(/[^0-9]/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
