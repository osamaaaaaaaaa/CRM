import type { Database } from '../../types/database';

export type Invoice = Database['public']['Tables']['invoices']['Row'];
export type InvoiceInsert = Omit<
  Database['public']['Tables']['invoices']['Insert'],
  | 'id'
  | 'tenant_id'
  | 'created_by'
  | 'created_at'
  | 'updated_at'
  | 'number'
  | 'serial_year'
  | 'serial_no'
>;
export type InvoiceUpdate = Omit<
  Database['public']['Tables']['invoices']['Update'],
  | 'id'
  | 'tenant_id'
  | 'created_by'
  | 'created_at'
  | 'updated_at'
  | 'number'
  | 'serial_year'
  | 'serial_no'
>;

export type InvoiceLine = Database['public']['Tables']['invoice_lines']['Row'];

/**
 * What the editor collects for one line. Totals are computed by the database. An optional
 * stock item turns the line into stock that leaves the warehouse when the invoice is issued;
 * a line with no item is a service.
 */
export interface InvoiceLineInput {
  description: string;
  item_code: string | null;
  stock_item_id: string | null;
  quantity_milli: number;
  unit_price_minor: number;
}

/**
 * `draft` and `sent` are the life the editor gives an invoice; `partially_paid`, `paid` and
 * `void` are written by the payments and the cancellation, never by the editor.
 */
export type InvoiceStatus = 'draft' | 'sent' | 'partially_paid' | 'paid' | 'void';
export type InvoiceDisplayStatus = InvoiceStatus | 'overdue';

/** Everything the editor writes. The number, the totals and the payments are never part of it. */
export interface InvoiceInput {
  buyer_name: string;
  buyer_tax_number: string | null;
  buyer_address: string | null;
  seller_name: string;
  seller_tax_number: string | null;
  seller_address: string | null;
  company_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
  /** Who owns the invoice; owner and admin only, null for a document written by a rep. */
  owner_id: string | null;
  /** Set when the invoice is written from a quotation; the deal follows from it. */
  quotation_id: string | null;
  issue_date: string;
  due_date: string | null;
  discount_minor: number;
  /** The tenant's rate by default; zero only when the user chose to invoice without VAT. */
  vat_rate_bp: number;
  notes: string | null;
  lines: InvoiceLineInput[];
}

export interface InvoiceWithLines {
  invoice: Invoice;
  lines: InvoiceLine[];
}
