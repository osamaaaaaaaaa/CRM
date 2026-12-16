import { supabase } from '../../lib/supabase';
import type { Invoice, InvoiceInput, InvoiceLine, InvoiceStatus } from './types';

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
    issue_date: input.issue_date,
    due_date: input.due_date || null,
    notes: input.notes?.trim() || null,
  };
}

/**
 * Create an invoice and its lines.
 *
 * The discount is written after the lines exist: the database refuses a discount larger
 * than the subtotal, and an invoice with no lines yet has a subtotal of zero. The row that
 * comes back is re-read, so every total is the one the database computed.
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
      // Never leave a numbered invoice behind with no lines.
      await supabase.from('invoices').delete().eq('id', created.id);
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

export async function updateInvoiceStatus(id: string, status: InvoiceStatus): Promise<Invoice> {
  const { data, error } = await supabase
    .from('invoices')
    .update({ status, paid_at: status === 'paid' ? new Date().toISOString() : null })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteInvoice(id: string): Promise<void> {
  const { error } = await supabase.from('invoices').delete().eq('id', id);
  if (error) throw error;
}
