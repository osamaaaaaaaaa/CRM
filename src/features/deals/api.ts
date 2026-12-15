import { supabase } from '../../lib/supabase';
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
