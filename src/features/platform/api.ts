import { supabase } from '../../lib/supabase';
import type { ExtendInput, PlatformTenant, TenantActivity, TenantBilling } from './types';

export async function fetchTenants(): Promise<PlatformTenant[]> {
  const { data, error } = await supabase.rpc('platform_list_tenants');
  if (error) throw error;
  return (data ?? []) as PlatformTenant[];
}

export async function fetchTenantActivity(): Promise<TenantActivity[]> {
  const { data, error } = await supabase.rpc('platform_tenant_activity');
  if (error) throw error;
  return (data ?? []) as TenantActivity[];
}

export async function fetchTenantBilling(): Promise<TenantBilling[]> {
  const { data, error } = await supabase.rpc('platform_tenant_billing');
  if (error) throw error;
  return (data ?? []) as TenantBilling[];
}

/** Adds paid periods to the end of the running one, recording the payment like activation. */
export async function extendSubscription(input: ExtendInput): Promise<void> {
  const { error } = await supabase.rpc('platform_extend_subscription', {
    p_tenant: input.tenantId,
    p_periods: input.periods,
    p_payment_method: input.paymentMethod,
    p_payment_reference: input.paymentReference.trim() ? input.paymentReference.trim() : null,
    p_note: input.note.trim() ? input.note.trim() : null,
  });
  if (error) throw error;
}

/** Lifts a suspension without re-selling the period that is already paid for. */
export async function resumeSubscription(tenantId: string, note: string): Promise<void> {
  const { error } = await supabase.rpc('platform_resume_subscription', {
    p_tenant: tenantId,
    p_note: note.trim() ? note.trim() : null,
  });
  if (error) throw error;
}
