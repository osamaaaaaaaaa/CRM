import { supabase } from '../../lib/supabase';
import type { Database } from '../../types/database';
import type { MatchCriteria, MatchCriteriaInput, MatchRecordKind } from './types';

type MatchCriteriaInsert = Database['public']['Tables']['match_criteria']['Insert'];

const COLUMN: Record<MatchRecordKind, 'lead_id' | 'deal_id' | 'contact_id'> = {
  lead: 'lead_id',
  deal: 'deal_id',
  contact: 'contact_id',
};

export async function listMatchCriteria(): Promise<MatchCriteria[]> {
  const { data, error } = await supabase
    .from('match_criteria')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  return data;
}

export async function getMatchCriteria(
  kind: MatchRecordKind,
  recordId: string
): Promise<MatchCriteria | null> {
  const { data, error } = await supabase
    .from('match_criteria')
    .select('*')
    .eq(COLUMN[kind], recordId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveMatchCriteria(
  kind: MatchRecordKind,
  recordId: string,
  input: MatchCriteriaInput
): Promise<MatchCriteria> {
  const existing = await getMatchCriteria(kind, recordId);
  const patch = {
    project_id: input.projectId,
    district: input.district,
    budget_from_minor: input.budgetFromMinor,
    budget_to_minor: input.budgetToMinor,
    rooms: input.rooms,
    unit_type: input.unitType,
    note: input.note,
  };

  if (existing) {
    const { data, error } = await supabase
      .from('match_criteria')
      .update(patch)
      .eq('id', existing.id)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  }

  // One literal per parent, so the insert is typed against the row it actually writes.
  const row: MatchCriteriaInsert =
    kind === 'lead'
      ? { ...patch, lead_id: recordId }
      : kind === 'deal'
        ? { ...patch, deal_id: recordId }
        : { ...patch, contact_id: recordId };

  const { data, error } = await supabase.from('match_criteria').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function deleteMatchCriteria(id: string): Promise<void> {
  const { error } = await supabase.from('match_criteria').delete().eq('id', id);
  if (error) throw error;
}
