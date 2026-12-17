import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type {
  Deal,
  DealInsert,
  DealUpdate,
  PipelineStage,
  PipelineStageInsert,
  PipelineStageUpdate,
} from './types';

export async function ensureAndListStages(): Promise<PipelineStage[]> {
  const { data, error } = await supabase.rpc('ensure_default_pipeline_stages');
  if (error) throw error;
  return data;
}

export async function createStage(input: PipelineStageInsert): Promise<PipelineStage> {
  const { data, error } = await supabase.from('pipeline_stages').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateStage(id: string, patch: PipelineStageUpdate): Promise<PipelineStage> {
  const { data, error } = await supabase
    .from('pipeline_stages')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteStage(id: string): Promise<void> {
  const { error } = await supabase.from('pipeline_stages').delete().eq('id', id);
  if (error) throw error;
}

export async function listDeals(): Promise<Deal[]> {
  const { data, error } = await supabase
    .from('deals')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}

export const DEAL_SORTS = [
  'title',
  'amount_minor',
  'expected_close_date',
  'priority',
  'created_at',
] as const;
export type DealSort = (typeof DEAL_SORTS)[number];

export interface DealListParams {
  page: number;
  pageSize: number;
  sort: DealSort;
  dir: SortDir;
  search: string;
  stageId?: string;
  priority?: string;
  companyId?: string;
}

/** One page of deals, filtered and ordered by the database. */
export async function listDealsPage(params: DealListParams): Promise<Page<Deal>> {
  let query = supabase.from('deals').select('*', { count: 'exact' });
  if (params.stageId) query = query.eq('stage_id', params.stageId);
  if (params.priority) query = query.eq('priority', params.priority);
  if (params.companyId) query = query.eq('company_id', params.companyId);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['title', 'notes'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getDealById(id: string): Promise<Deal | null> {
  const { data, error } = await supabase.from('deals').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createDeal(input: DealInsert): Promise<Deal> {
  const { data, error } = await supabase.from('deals').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateDeal(id: string, patch: DealUpdate): Promise<Deal> {
  const { data, error } = await supabase
    .from('deals')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteDeal(id: string): Promise<void> {
  const { error } = await supabase.from('deals').delete().eq('id', id);
  if (error) throw error;
}
