import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type { Invoice, InvoiceInput, InvoiceLine } from './types';

export const INVOICE_SORTS = [
  'issue_date',
  'due_date',
  'total_minor',
  'number',
  'buyer_name',
] as const;
export type InvoiceSort = (typeof INVOICE_SORTS)[number];

/**
 * The invoice tabs. `overdue` is a sent invoice past its due date; `partially_paid` and `void`
 * are the chain's own statuses, so the tabs and the rows cannot disagree about what exists.
 */
export type InvoiceTab = 'all' | 'draft' | 'sent' | 'partially_paid' | 'paid' | 'overdue' | 'void';

/** An invoice row with its receipts, so the balance is computed from this invoice's own rows. */
export type InvoiceListRow = Invoice & { payments: Array<{ amount_minor: number }> };

export interface InvoiceListParams {
  page: number;
  pageSize: number;
  sort: InvoiceSort;
  dir: SortDir;
  search: string;
  tab: InvoiceTab;
  companyId?: string;
}

export async function listInvoicesPage(params: InvoiceListParams): Promise<Page<InvoiceListRow>> {
  // The receipts come with the row: an invoice's balance is the sum of its own payments, so it
  // never needs the tenant's whole payment ledger loaded in the browser.
  let query = supabase
    .from('invoices')
    .select('*, payments:invoice_payments(amount_minor)', { count: 'exact' });
  const today = new Date().toISOString().slice(0, 10);
  if (params.tab === 'draft') query = query.eq('status', 'draft');
  if (params.tab === 'sent') query = query.eq('status', 'sent').gte('due_date', today);
  if (params.tab === 'partially_paid') query = query.eq('status', 'partially_paid');
  if (params.tab === 'paid') query = query.eq('status', 'paid');
  if (params.tab === 'void') query = query.eq('status', 'void');
  if (params.tab === 'overdue') query = query.eq('status', 'sent').lt('due_date', today);
  if (params.companyId) query = query.eq('company_id', params.companyId);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['number', 'buyer_name'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: (data ?? []) as unknown as InvoiceListRow[], total: count ?? 0 };
}

/** How many invoices sit in each tab, counted by the server. */
export async function countInvoicesByTab(): Promise<Record<InvoiceTab, number>> {
  const today = new Date().toISOString().slice(0, 10);
  const build = (apply?: (query: ReturnType<typeof baseQuery>) => void) => {
    const query = baseQuery();
    apply?.(query);
    return query;
  };
  function baseQuery() {
    return supabase.from('invoices').select('id', { count: 'exact', head: true });
  }
  const [all, draft, sent, partial, paid, overdue, voided] = await Promise.all([
    build(),
    build((q) => q.eq('status', 'draft')),
    build((q) => q.eq('status', 'sent').gte('due_date', today)),
    build((q) => q.eq('status', 'partially_paid')),
    build((q) => q.eq('status', 'paid')),
    build((q) => q.eq('status', 'sent').lt('due_date', today)),
    build((q) => q.eq('status', 'void')),
  ]);
  for (const result of [all, draft, sent, partial, paid, overdue, voided]) {
    if (result.error) throw result.error;
  }
  return {
    all: all.count ?? 0,
    draft: draft.count ?? 0,
    sent: sent.count ?? 0,
    partially_paid: partial.count ?? 0,
    paid: paid.count ?? 0,
    overdue: overdue.count ?? 0,
    void: voided.count ?? 0,
  };
}

const LIST_LIMIT = 500;

export async function listInvoices(): Promise<Invoice[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .order('issue_date', { ascending: false })
    .order('serial_no', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return data;
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  const { data, error } = await supabase.from('invoices').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listInvoiceLines(invoiceId: string): Promise<InvoiceLine[]> {
  const { data, error } = await supabase
    .from('invoice_lines')
    .select('*')
    .eq('invoice_id', invoiceId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

function lineRows(invoiceId: string, input: InvoiceInput) {
  return input.lines.map((line, index) => ({
    invoice_id: invoiceId,
    description: line.description.trim(),
    item_code: line.item_code && line.item_code.trim() ? line.item_code.trim() : null,
    stock_item_id: line.stock_item_id,
    quantity_milli: line.quantity_milli,
    unit_price_minor: line.unit_price_minor,
    position: (index + 1) * 10,
  }));
}

function headerPatch(input: InvoiceInput) {
  return {
    buyer_name: input.buyer_name.trim(),
    buyer_tax_number: input.buyer_tax_number?.trim() || null,
    buyer_address: input.buyer_address?.trim() || null,
    seller_name: input.seller_name.trim(),
    seller_tax_number: input.seller_tax_number?.trim() || null,
    seller_address: input.seller_address?.trim() || null,
    company_id: input.company_id || null,
    contact_id: input.contact_id || null,
    deal_id: input.deal_id || null,
    owner_id: input.owner_id || null,
    quotation_id: input.quotation_id || null,
    issue_date: input.issue_date,
    due_date: input.due_date || null,
    vat_rate_bp: input.vat_rate_bp,
    notes: input.notes?.trim() || null,
  };
}

/**
 * Create an invoice and its lines.
 *
 * The discount is written after the lines exist: the database refuses a discount larger
 * than the subtotal, and an invoice with no lines yet has a subtotal of zero. The row that
 * comes back is re-read, so every total is the one the database computed.
 *
 * If the lines cannot be written, the numbered invoice is cancelled rather than left behind:
 * a number that has been issued is never deleted, so the only honest way to drop a header that
 * never got its lines is to void it with the reason.
 */
export async function createInvoice(input: InvoiceInput): Promise<Invoice> {
  const { data: created, error: headerError } = await supabase
    .from('invoices')
    .insert({ ...headerPatch(input), discount_minor: 0 })
    .select('*')
    .single();
  if (headerError) throw headerError;

  const rows = lineRows(created.id, input);
  if (rows.length > 0) {
    const { error: linesError } = await supabase.from('invoice_lines').insert(rows);
    if (linesError) {
      await supabase.rpc('void_invoice', {
        p_invoice_id: created.id,
        p_reason: 'لم تكتمل بنود الفاتورة',
      });
      throw linesError;
    }
  }

  if (input.discount_minor > 0) {
    const { error: discountError } = await supabase
      .from('invoices')
      .update({ discount_minor: input.discount_minor })
      .eq('id', created.id);
    if (discountError) throw discountError;
  }

  const saved = await getInvoiceById(created.id);
  if (!saved) throw new Error('invoice_not_found');
  return saved;
}

/** Replace the header and the whole line set of an existing invoice. */
export async function updateInvoice(id: string, input: InvoiceInput): Promise<Invoice> {
  const { error: headerError } = await supabase
    .from('invoices')
    .update({ ...headerPatch(input), discount_minor: 0 })
    .eq('id', id);
  if (headerError) throw headerError;

  const { error: clearError } = await supabase.from('invoice_lines').delete().eq('invoice_id', id);
  if (clearError) throw clearError;

  const rows = lineRows(id, input);
  if (rows.length > 0) {
    const { error: linesError } = await supabase.from('invoice_lines').insert(rows);
    if (linesError) throw linesError;
  }

  if (input.discount_minor > 0) {
    const { error: discountError } = await supabase
      .from('invoices')
      .update({ discount_minor: input.discount_minor })
      .eq('id', id);
    if (discountError) throw discountError;
  }

  const saved = await getInvoiceById(id);
  if (!saved) throw new Error('invoice_not_found');
  return saved;
}

/**
 * Move an invoice between the two states the editor owns.
 *
 * `paid` and `partially_paid` are deliberately not accepted here: they are the database's
 * reading of the recorded payments, and a screen that could set them by hand would let an
 * invoice claim money that was never received.
 */
export async function updateInvoiceStatus(id: string, status: 'draft' | 'sent'): Promise<Invoice> {
  const { data, error } = await supabase
    .from('invoices')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

/**
 * Cancel an invoice. The number stays on the record and is never reused, which is what keeps
 * the series unbroken; the reason is required and shows on the invoice afterwards.
 */
export async function voidInvoice(id: string, reason: string): Promise<Invoice> {
  const { data, error } = await supabase.rpc('void_invoice', {
    p_invoice_id: id,
    p_reason: reason,
  });
  if (error) throw error;
  return data as Invoice;
}
