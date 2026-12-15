import { supabase } from '../../lib/supabase';
import type { ConvertLeadParams, Lead, LeadInsert, LeadUpdate } from './types';

export async function listLeads(): Promise<Lead[]> {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) throw error;
  return data;
}

export async function getLeadById(id: string): Promise<Lead | null> {
  const { data, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createLead(input: LeadInsert): Promise<Lead> {
  const { data, error } = await supabase.from('leads').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateLead(id: string, patch: LeadUpdate): Promise<Lead> {
  const { data, error } = await supabase
    .from('leads')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteLead(id: string): Promise<void> {
  const { error } = await supabase.from('leads').delete().eq('id', id);
  if (error) throw error;
}

export async function convertLeadToContact(params: ConvertLeadParams): Promise<string> {
  const { data, error } = await supabase.rpc('convert_lead_to_contact', {
    p_lead_id: params.leadId,
    p_create_company: params.createCompany,
    p_create_deal: params.createDeal,
    p_deal_title: params.dealTitle,
    p_deal_amount_minor: params.dealAmountMinor,
  });

  if (error) throw error;
  return data;
}
