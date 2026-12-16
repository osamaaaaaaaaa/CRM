import { supabase } from '../../lib/supabase';
import type { BillingInterval, MySubscription, Plan, PlatformTenant, PlanCode } from './types';

/** Every plan, active or not. The tenant screen filters; the platform screen edits. */
export async function fetchPlans(): Promise<Plan[]> {
  const { data, error } = await supabase.from('plans').select('*').order('sort_order');
  if (error) throw error;
  return data;
}

/** The signed-in tenant's plan, state and usage. Null only when the caller has no tenant. */
export async function fetchMySubscription(): Promise<MySubscription | null> {
  const { data, error } = await supabase.rpc('my_subscription');
  if (error) throw error;
  const rows = (data ?? []) as MySubscription[];
  return rows[0] ?? null;
}

export async function fetchIsPlatformAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_platform_admin');
  if (error) throw error;
  return data === true;
}

export async function fetchPlatformTenants(): Promise<PlatformTenant[]> {
  const { data, error } = await supabase.rpc('platform_list_tenants');
  if (error) throw error;
  return (data ?? []) as PlatformTenant[];
}

/** A tenant owner asking for a plan. One pending request per tenant; a second ask replaces it. */
export async function requestSubscriptionChange(
  planCode: PlanCode,
  interval: BillingInterval,
  note: string
): Promise<string> {
  const { data, error } = await supabase.rpc('request_subscription_change', {
    p_plan_code: planCode,
    p_billing_interval: interval,
    p_note: note.trim() ? note.trim() : null,
  });
  if (error) throw error;
  return data;
}

export interface ActivationInput {
  tenantId: string;
  planCode: PlanCode;
  interval: BillingInterval;
  periods: number;
  paymentMethod: string | null;
  paymentReference: string;
  note: string;
}

export async function activateSubscription(input: ActivationInput): Promise<void> {
  const { error } = await supabase.rpc('platform_activate_subscription', {
    p_tenant: input.tenantId,
    p_plan_code: input.planCode,
    p_billing_interval: input.interval,
    p_periods: input.periods,
    p_payment_method: input.paymentMethod,
    p_payment_reference: input.paymentReference.trim() ? input.paymentReference.trim() : null,
    p_note: input.note.trim() ? input.note.trim() : null,
  });
  if (error) throw error;
}

export async function setSubscriptionStatus(
  tenantId: string,
  status: 'past_due' | 'canceled',
  note: string
): Promise<void> {
  const { error } = await supabase.rpc('platform_set_subscription_status', {
    p_tenant: tenantId,
    p_status: status,
    p_note: note.trim() ? note.trim() : null,
  });
  if (error) throw error;
}

export async function rejectSubscriptionRequest(requestId: string, note: string): Promise<void> {
  const { error } = await supabase.rpc('platform_reject_request', {
    p_request: requestId,
    p_note: note.trim() ? note.trim() : null,
  });
  if (error) throw error;
}

export interface PlanSaveInput {
  code: PlanCode;
  priceMonthMinor: number;
  priceYearMinor: number;
  maxUsers: number | null;
  maxLeads: number | null;
  isActive: boolean;
}

export async function savePlan(input: PlanSaveInput): Promise<void> {
  const { error } = await supabase.rpc('platform_save_plan', {
    p_code: input.code,
    p_price_month_minor: input.priceMonthMinor,
    p_price_year_minor: input.priceYearMinor,
    p_max_users: input.maxUsers,
    p_max_leads: input.maxLeads,
    p_is_active: input.isActive,
  });
  if (error) throw error;
}
