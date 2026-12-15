import { supabase } from '../../lib/supabase';
import type { Unit, UnitInsert, UnitPhoto, UnitUpdate } from './types';

export async function listUnits(): Promise<Unit[]> {
  const { data, error } = await supabase
    .from('units')
    .select('*')
    .order('code', { ascending: true })
    .limit(500);
  if (error) throw error;
  return data;
}

export async function getUnitById(id: string): Promise<Unit | null> {
  const { data, error } = await supabase.from('units').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createUnit(input: UnitInsert): Promise<Unit> {
  const { data, error } = await supabase.from('units').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateUnit(id: string, patch: UnitUpdate): Promise<Unit> {
  const { data, error } = await supabase
    .from('units')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteUnit(id: string): Promise<void> {
  const { error } = await supabase.from('units').delete().eq('id', id);
  if (error) throw error;
}

export async function listUnitPhotos(): Promise<UnitPhoto[]> {
  const { data, error } = await supabase
    .from('unit_photos')
    .select('*')
    .order('position', { ascending: true })
    .limit(1000);
  if (error) throw error;
  return data;
}

export async function addUnitPhoto(input: {
  unit_id: string;
  path: string;
  position: number;
}): Promise<UnitPhoto> {
  const { data, error } = await supabase.from('unit_photos').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function deleteUnitPhoto(id: string): Promise<void> {
  const { error } = await supabase.from('unit_photos').delete().eq('id', id);
  if (error) throw error;
}
