import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type { Contact, ContactInsert, ContactUpdate } from './types';

export const CONTACT_SORTS = ['name', 'city', 'created_at'] as const;
export type ContactSort = (typeof CONTACT_SORTS)[number];

export interface ContactListParams {
  page: number;
  pageSize: number;
  sort: ContactSort;
  dir: SortDir;
  search: string;
  companyId?: string;
  hasEmail?: boolean;
}

/** One page of contacts, filtered and ordered by the database. */
export async function listContactsPage(params: ContactListParams): Promise<Page<Contact>> {
  let query = supabase.from('contacts').select('*', { count: 'exact' });
  if (params.companyId) query = query.eq('company_id', params.companyId);
  if (params.hasEmail) query = query.not('email', 'is', null).neq('email', '');
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['name', 'job_title', 'phone', 'email'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function listContacts(): Promise<Contact[]> {
  const { data, error } = await supabase
    .from('contacts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}

export async function getContactById(id: string): Promise<Contact | null> {
  const { data, error } = await supabase.from('contacts').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createContact(input: ContactInsert): Promise<Contact> {
  const { data, error } = await supabase.from('contacts').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateContact(id: string, patch: ContactUpdate): Promise<Contact> {
  const { data, error } = await supabase
    .from('contacts')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteContact(id: string): Promise<void> {
  const { error } = await supabase.from('contacts').delete().eq('id', id);
  if (error) throw error;
}
