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
 * stock item turns the line into stock that leaves the warehouse when the invoice is
 * issued; a line with no item is a service.
 */
export interface InvoiceLineInput {
  description: string;
  item_code: string | null;
  stock_item_id: string | null;
  quantity_milli: number;
  unit_price_minor: number;
}

export type InvoiceStatus = 'draft' | 'sent' | 'paid';
export type InvoiceDisplayStatus = InvoiceStatus | 'overdue';

/** Everything the editor writes. The number and the totals are never part of it. */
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
  issue_date: string;
  due_date: string | null;
  discount_minor: number;
  notes: string | null;
  lines: InvoiceLineInput[];
}

export interface InvoiceWithLines {
  invoice: Invoice;
  lines: InvoiceLine[];
}
