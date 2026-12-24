import type { Database } from '../../types/database';

export type Quotation = Database['public']['Tables']['quotations']['Row'];
export type QuotationLine = Database['public']['Tables']['quotation_lines']['Row'];

export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected';
export type QuotationDisplayStatus = QuotationStatus | 'expired';

/** What the editor collects for one line. Totals are computed by the database. */
export interface QuotationLineInput {
  description: string;
  item_code: string | null;
  quantity_milli: number;
  unit_price_minor: number;
}

/** Everything the editor writes. The number and the totals are never part of it. */
export interface QuotationInput {
  buyer_name: string;
  buyer_tax_number: string | null;
  buyer_address: string | null;
  seller_name: string;
  seller_tax_number: string | null;
  seller_address: string | null;
  company_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
  /** Who owns the quotation; owner and admin only, null for a document written by a rep. */
  owner_id: string | null;
  issue_date: string;
  valid_until: string | null;
  discount_minor: number;
  /** The rate the quotation was written on; zero means it was quoted without VAT. */
  vat_rate_bp: number;
  notes: string | null;
  lines: QuotationLineInput[];
}
