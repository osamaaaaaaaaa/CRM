import { supabase } from '../../lib/supabase';
import type { LeadDistribution, RotationMember } from './types';

export async function getLeadDistribution(): Promise<LeadDistribution | null> {
  const { data, error } = await supabase.from('lead_distribution').select('*').maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveLeadDistribution(enabled: boolean): Promise<void> {
  const { error } = await supabase
    .from('lead_distribution')
    .upsert({ enabled }, { onConflict: 'tenant_id' });

  if (error) throw error;
}

export async function listRotationMembers(): Promise<RotationMember[]> {
  const { data, error } = await supabase.rpc('list_distribution_members');
  if (error) throw error;
  return data;
}

/** The manual re-roll. Returns the user the lead went to, or null when nobody is eligible. */
export async function assignLeadOwner(leadId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('assign_lead_owner', { p_lead_id: leadId });
  if (error) throw error;
  return data ?? null;
}
