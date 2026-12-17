import { supabase } from '../../lib/supabase';
import type { InvoicePayment, PaymentInput } from './types';

const LIST_LIMIT = 2000;

/**
 * Every receipt the tenant has recorded, newest first.
 *
 * One read feeds the invoice screen, the invoices list, the collections screen and the
 * forecast, so the four can never disagree about how much was collected. The volume is one row
 * per payment, not one per invoice, and the screens only ever need the totals per invoice.
 */
export async function listInvoicePayments(): Promise<InvoicePayment[]> {
  const { data, error } = await supabase
    .from('invoice_payments')
    .select('*')
    .order('paid_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return data;
}

export async function listPaymentsForInvoice(invoiceId: string): Promise<InvoicePayment[]> {
  const { data, error } = await supabase
    .from('invoice_payments')
    .select('*')
    .eq('invoice_id', invoiceId)
    .order('paid_on', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

/** Record one receipt. The invoice's status is derived from it by the database. */
export async function recordPayment(input: PaymentInput): Promise<InvoicePayment> {
  const { data, error } = await supabase
    .from('invoice_payments')
    .insert({
      invoice_id: input.invoice_id,
      amount_minor: input.amount_minor,
      method: input.method,
      paid_on: input.paid_on,
      reference: input.reference?.trim() || null,
      note: input.note?.trim() || null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deletePayment(id: string): Promise<void> {
  const { error } = await supabase.from('invoice_payments').delete().eq('id', id);
  if (error) throw error;
}
