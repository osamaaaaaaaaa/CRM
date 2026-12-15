import { supabase } from '../../lib/supabase';
import type { Quotation, QuotationInput, QuotationLine, QuotationStatus } from './types';

const LIST_LIMIT = 500;

export async function listQuotations(): Promise<Quotation[]> {
  const { data, error } = await supabase
    .from('quotations')
    .select('*')
    .order('issue_date', { ascending: false })
    .order('serial_no', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return data;
}

export async function getQuotationById(id: string): Promise<Quotation | null> {
  const { data, error } = await supabase.from('quotations').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listQuotationLines(quotationId: string): Promise<QuotationLine[]> {
  const { data, error } = await supabase
    .from('quotation_lines')
    .select('*')
    .eq('quotation_id', quotationId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

function lineRows(quotationId: string, input: QuotationInput) {
  return input.lines.map((line, index) => ({
    quotation_id: quotationId,
    description: line.description.trim(),
    item_code: line.item_code && line.item_code.trim() ? line.item_code.trim() : null,
    quantity_milli: line.quantity_milli,
    unit_price_minor: line.unit_price_minor,
    position: (index + 1) * 10,
  }));
}

function headerPatch(input: QuotationInput) {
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
    valid_until: input.valid_until || null,
    notes: input.notes?.trim() || null,
  };
}

/**
 * Create a quotation and its lines.
 *
 * The discount is written after the lines exist, for the same reason the invoice editor
 * does it that way: the database refuses a discount larger than the subtotal, and a
 * quotation with no lines yet has a subtotal of zero. The row that comes back is re-read,
 * so every total is the one the database computed.
 */
export async function createQuotation(input: QuotationInput): Promise<Quotation> {
  const { data: created, error: headerError } = await supabase
    .from('quotations')
    .insert({ ...headerPatch(input), discount_minor: 0 })
    .select('*')
    .single();
  if (headerError) throw headerError;

  const rows = lineRows(created.id, input);
  if (rows.length > 0) {
    const { error: linesError } = await supabase.from('quotation_lines').insert(rows);
    if (linesError) {
      // Never leave a numbered quotation behind with no lines.
      await supabase.from('quotations').delete().eq('id', created.id);
      throw linesError;
    }
  }

  if (input.discount_minor > 0) {
    const { error: discountError } = await supabase
      .from('quotations')
      .update({ discount_minor: input.discount_minor })
      .eq('id', created.id);
    if (discountError) throw discountError;
  }

  const saved = await getQuotationById(created.id);
  if (!saved) throw new Error('quotation_not_found');
  return saved;
}

/** Replace the header and the whole line set of an existing quotation. */
export async function updateQuotation(id: string, input: QuotationInput): Promise<Quotation> {
  const { error: headerError } = await supabase
    .from('quotations')
    .update({ ...headerPatch(input), discount_minor: 0 })
    .eq('id', id);
  if (headerError) throw headerError;

  const { error: clearError } = await supabase
    .from('quotation_lines')
    .delete()
    .eq('quotation_id', id);
  if (clearError) throw clearError;

  const rows = lineRows(id, input);
  if (rows.length > 0) {
    const { error: linesError } = await supabase.from('quotation_lines').insert(rows);
    if (linesError) throw linesError;
  }

  if (input.discount_minor > 0) {
    const { error: discountError } = await supabase
      .from('quotations')
      .update({ discount_minor: input.discount_minor })
      .eq('id', id);
    if (discountError) throw discountError;
  }

  const saved = await getQuotationById(id);
  if (!saved) throw new Error('quotation_not_found');
  return saved;
}

export async function updateQuotationStatus(
  id: string,
  status: QuotationStatus
): Promise<Quotation> {
  const stamp = new Date().toISOString();
  const { data, error } = await supabase
    .from('quotations')
    .update({
      status,
      accepted_at: status === 'accepted' ? stamp : null,
      rejected_at: status === 'rejected' ? stamp : null,
    })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

/**
 * Turn an accepted quotation into a draft invoice.
 *
 * The database does the work in one call: it writes the invoice header, copies every
 * line, lets the invoice triggers assign the number and compute the money, and links both
 * records. Returns the new invoice id.
 */
export async function convertQuotationToInvoice(quotationId: string): Promise<string> {
  const { data, error } = await supabase.rpc('convert_quotation_to_invoice', {
    p_quotation_id: quotationId,
  });
  if (error) throw error;
  return data;
}

export async function deleteQuotation(id: string): Promise<void> {
  const { error } = await supabase.from('quotations').delete().eq('id', id);
  if (error) throw error;
}
