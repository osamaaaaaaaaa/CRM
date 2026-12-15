/**
 * Shapes shared by the WhatsApp slice: the record a message goes out from, the
 * four follow-up templates, and the facts a template fills in.
 */

export type WhatsAppRecordKind = 'lead' | 'deal' | 'invoice';

/**
 * Everything the launcher needs from the page it sits on. `phones` is a
 * priority list (the contact's WhatsApp number first, then a company number),
 * and the link builder takes the first one that is a usable mobile.
 */
export interface WhatsAppTarget {
  kind: WhatsAppRecordKind;
  recordId: string;
  /** What the activity subject names: a lead's name, a deal's title, an invoice number. */
  recordName: string;
  /** What the message greets: the person on the other end. */
  customerName: string;
  amountMinor: number | null;
  invoiceNumber: string | null;
  /** ISO timestamp or date the template calls the deadline. */
  dueDate: string | null;
  paid: boolean;
  phones: Array<string | null | undefined>;
  leadId: string | null;
  dealId: string | null;
  contactId: string | null;
  companyId: string | null;
}

export type WhatsAppTemplateKey = 'firstContact' | 'afterQuote' | 'reminder' | 'thanksPayment';

/** Already formatted for Arabic: the amount carries its currency, the date is Cairo. */
export interface WhatsAppTemplateContext {
  customerName: string;
  senderCompany: string | null;
  amount: string | null;
  invoiceNumber: string | null;
  dueDate: string | null;
}
