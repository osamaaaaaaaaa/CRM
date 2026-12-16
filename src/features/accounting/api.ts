import { supabase } from '../../lib/supabase';
import type { AccountingInvoice, AccountingInvoiceLine, ExportData, ExportRange } from './types';

const PAGE_SIZE = 1000;
const LINE_CHUNK = 80;

/**
 * Every read the export needs, and nothing else.
 *
 * This module has no write path on purpose: the accounting export is a report, and a
 * report that could change a record is a different feature. `readonly.test.ts` asserts it.
 */
async function listInvoicesIssuedIn(range: ExportRange): Promise<AccountingInvoice[]> {
  const rows: AccountingInvoice[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('invoices')
      .select('*')
      .gte('issue_date', range.fromKey)
      .lte('issue_date', range.toKey)
      .order('issue_date', { ascending: true })
      .order('serial_no', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/**
 * Collections are keyed by the day the money came in, not the day the invoice was issued:
 * an invoice from September collected in December belongs in December's receipts.
 */
async function listInvoicesCollectedIn(range: ExportRange): Promise<AccountingInvoice[]> {
  const rows: AccountingInvoice[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('invoices')
      .select('*')
      .eq('status', 'paid')
      .gte('paid_at', range.fromIso)
      .lt('paid_at', range.toIso)
      .order('paid_at', { ascending: true })
      .order('serial_no', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** `in` is sent in chunks so a wide range cannot push the query string past the URL limit. */
async function listLinesFor(invoiceIds: string[]): Promise<AccountingInvoiceLine[]> {
  const rows: AccountingInvoiceLine[] = [];
  for (let index = 0; index < invoiceIds.length; index += LINE_CHUNK) {
    const chunk = invoiceIds.slice(index, index + LINE_CHUNK);
    const { data, error } = await supabase
      .from('invoice_lines')
      .select('*')
      .in('invoice_id', chunk)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) throw error;
    rows.push(...data);
  }
  return rows;
}

export async function loadExportData(range: ExportRange): Promise<ExportData> {
  const [issued, collected] = await Promise.all([
    listInvoicesIssuedIn(range),
    listInvoicesCollectedIn(range),
  ]);

  const byId = new Map<string, AccountingInvoice>();
  for (const invoice of [...issued, ...collected]) {
    byId.set(invoice.id, invoice);
  }
  const invoices = [...byId.values()];
  const lines = await listLinesFor(invoices.map((invoice) => invoice.id));

  return { invoices, lines };
}
