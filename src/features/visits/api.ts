import { supabase } from '../../lib/supabase';
import type { UnitVisit, UnitVisitInsert } from './types';

export async function listUnitVisits(): Promise<UnitVisit[]> {
  const { data, error } = await supabase
    .from('unit_visits')
    .select('*')
    .order('scheduled_at', { ascending: true })
    .limit(400);
  if (error) throw error;
  return data;
}

export async function createUnitVisit(input: UnitVisitInsert): Promise<UnitVisit> {
  const { data, error } = await supabase.from('unit_visits').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateUnitVisit(
  id: string,
  patch: Partial<UnitVisitInsert> & { completed_at?: string | null }
): Promise<UnitVisit> {
  const { data, error } = await supabase
    .from('unit_visits')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteUnitVisit(id: string): Promise<void> {
  const { error } = await supabase.from('unit_visits').delete().eq('id', id);
  if (error) throw error;
}
