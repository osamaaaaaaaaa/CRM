import { ar } from '../../i18n/ar';
import { supabase } from '../../lib/supabase';
import type { Invoice } from '../invoices/types';
import type { Installment, PaymentPlan, PaymentPlanInput } from './types';

/**
 * The schedule and the invoices are written by the RPCs in
 * `supabase/migrations/20261216003000_payment_plans.sql`; this module only calls them.
 *
 * The invoice line is a whole Arabic sentence from `ar.ts` with `{n}`, `{count}` and `{deal}`
 * placeholders, filled in the database for each installment, so the text a customer reads on
 * the invoice is translated in the same file as the rest of the app.
 */
function lineTemplates() {
  return {
    p_line_template: ar.paymentPlans.invoiceLineInstallment,
    p_down_line_template: ar.paymentPlans.invoiceLineDownPayment,
  };
}

function planArgs(input: PaymentPlanInput) {
  return {
    p_total_minor: input.totalMinor,
    p_down_payment_minor: input.downPaymentMinor,
    p_installments: input.installmentsCount,
    p_frequency: input.frequency,
    p_start_date: input.startDate,
    p_vat_rate_bp: input.vatRateBp,
    p_notes: input.notes ?? '',
    ...lineTemplates(),
  };
}

export async function getPaymentPlanByDeal(dealId: string): Promise<PaymentPlan | null> {
  const { data, error } = await supabase
    .from('payment_plans')
    .select('*')
    .eq('deal_id', dealId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function listInstallments(planId: string): Promise<Installment[]> {
  const { data, error } = await supabase
    .from('installments')
    .select('*')
    .eq('plan_id', planId)
    .order('seq', { ascending: true });
  if (error) throw error;
  return data;
}

/** The invoices generated from this deal's schedule, which is where their money is read from. */
export async function listDealInvoices(dealId: string): Promise<Invoice[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('deal_id', dealId)
    .order('due_date', { ascending: true });
  if (error) throw error;
  return data;
}

/** Saves a plan and writes its schedule. Returns the new plan id. */
export async function createPaymentPlan(dealId: string, input: PaymentPlanInput): Promise<string> {
  const { data, error } = await supabase.rpc('create_payment_plan', {
    p_deal_id: dealId,
    ...planArgs(input),
  });
  if (error) throw error;
  return data;
}

/**
 * Rebuilds an existing plan. The database refuses once a generated invoice has left draft, so a
 * change can never duplicate an invoice or leave one pointing at nothing.
 */
export async function replacePaymentPlan(planId: string, input: PaymentPlanInput): Promise<string> {
  const { data, error } = await supabase.rpc('replace_payment_plan', {
    p_plan_id: planId,
    ...planArgs(input),
  });
  if (error) throw error;
  return data;
}

/** Issues the invoice for every installment due within the horizon that has none. */
export async function issueInstallmentInvoices(
  planId: string,
  horizonDays: number
): Promise<number> {
  const { data, error } = await supabase.rpc('issue_installment_invoices', {
    p_plan_id: planId,
    p_horizon_days: horizonDays,
    ...lineTemplates(),
  });
  if (error) throw error;
  return data ?? 0;
}

export async function deletePaymentPlan(planId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_payment_plan', { p_plan_id: planId });
  if (error) throw error;
}
