import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

export async function getInitialSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) return null;

  const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError) {
    return data.session;
  }
  return refreshed.session ?? data.session;
}

export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUpWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function createTenant(
  name: string,
  businessType: string,
  planCode: string
): Promise<string> {
  const { data, error } = await supabase.rpc('create_tenant', {
    p_name: name,
    p_business_type: businessType,
    p_plan_code: planCode,
  });
  if (error) throw error;

  const { error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError) throw refreshError;

  return data;
}
