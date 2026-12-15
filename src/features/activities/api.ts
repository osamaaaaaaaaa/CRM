import { supabase } from '../../lib/supabase';
import type { Activity, ActivityInsert, ActivityUpdate } from './types';

export async function listActivities(): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  return data;
}

export async function getActivityById(id: string): Promise<Activity | null> {
  const { data, error } = await supabase.from('activities').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createActivity(input: ActivityInsert): Promise<Activity> {
  const { data, error } = await supabase.from('activities').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateActivity(id: string, patch: ActivityUpdate): Promise<Activity> {
  const { data, error } = await supabase
    .from('activities')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteActivity(id: string): Promise<void> {
  const { error } = await supabase.from('activities').delete().eq('id', id);
  if (error) throw error;
}
