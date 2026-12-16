import type { Database } from '../../types/database';

export type AccountingInvoice = Database['public']['Tables']['invoices']['Row'];
export type AccountingInvoiceLine = Database['public']['Tables']['invoice_lines']['Row'];

/** The three things a bookkeeper needs out of the CRM, each its own sheet or file. */
export type ExportSection = 'invoices' | 'collections' | 'customers';

export const EXPORT_SECTIONS: readonly ExportSection[] = ['invoices', 'collections', 'customers'];

export type ExportFormat = 'xlsx' | 'csv';

/**
 * The range the screen picked, as Cairo calendar days (`YYYY-MM-DD`, both inclusive) plus
 * the instants they stand for: the start of the first day and the start of the day after
 * the last, so a query can use `>= fromIso and < toIso` and never lose a record to the
 * hour it was created at. The shape is the one `features/reports/range` already returns.
 */
export interface ExportRange {
  fromKey: string;
  toKey: string;
  fromIso: string;
  toIso: string;
}

export interface ExportData {
  /**
   * Invoices issued inside the range, plus every invoice collected inside it (which may
   * have been issued earlier), deduplicated by id.
   */
  invoices: AccountingInvoice[];
  /** The lines of every invoice above. */
  lines: AccountingInvoiceLine[];
}
