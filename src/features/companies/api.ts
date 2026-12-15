import { supabase } from '../../lib/supabase';
import type { Company, CompanyInsert, CompanyUpdate } from './types';

export async function listCompanies(): Promise<Company[]> {
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}

export async function getCompanyById(id: string): Promise<Company | null> {
  const { data, error } = await supabase.from('companies').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createCompany(input: CompanyInsert): Promise<Company> {
  const { data, error } = await supabase.from('companies').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateCompany(id: string, patch: CompanyUpdate): Promise<Company> {
  const { data, error } = await supabase
    .from('companies')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteCompany(id: string): Promise<void> {
  const { error } = await supabase.from('companies').delete().eq('id', id);
  if (error) throw error;
}
