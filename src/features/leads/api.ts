import { supabase } from '../../lib/supabase';
import type { Lead, LeadInsert } from './types';

export async function listLeads(): Promise<Lead[]> {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw error;
  return data;
}

export async function getLeadById(id: string): Promise<Lead | null> {
  const { data, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createLead(input: LeadInsert): Promise<Lead> {
  const payload: LeadInsert = {
    name: input.name,
    phone: input.phone && input.phone.trim().length > 0 ? input.phone.trim() : null,
  };

  const { data, error } = await supabase.from('leads').insert(payload).select('*').single();
  if (error) throw error;
  return data;
}
