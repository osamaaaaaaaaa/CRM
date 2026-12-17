import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type { Broker, BrokerInsert } from './types';

export const BROKER_SORTS = ['name', 'company_name', 'created_at'] as const;
export type BrokerSort = (typeof BROKER_SORTS)[number];

export interface BrokerListParams {
  page: number;
  pageSize: number;
  sort: BrokerSort;
  dir: SortDir;
  search: string;
  activeOnly?: boolean;
}

/** One page of brokers, filtered and ordered by the database. */
export async function listBrokersPage(params: BrokerListParams): Promise<Page<Broker>> {
  let query = supabase.from('brokers').select('*', { count: 'exact' });
  if (params.activeOnly) query = query.eq('is_active', true);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['name', 'company_name', 'phone', 'email'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function listBrokers(): Promise<Broker[]> {
  const { data, error } = await supabase
    .from('brokers')
    .select('*')
    .order('name', { ascending: true })
    .limit(300);
  if (error) throw error;
  return data;
}

export async function createBroker(input: BrokerInsert): Promise<Broker> {
  const { data, error } = await supabase.from('brokers').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateBroker(id: string, patch: Partial<BrokerInsert>): Promise<Broker> {
  const { data, error } = await supabase
    .from('brokers')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteBroker(id: string): Promise<void> {
  const { error } = await supabase.from('brokers').delete().eq('id', id);
  if (error) throw error;
}
