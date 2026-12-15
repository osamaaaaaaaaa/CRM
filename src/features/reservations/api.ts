import { supabase } from '../../lib/supabase';
import type { UnitHold } from './types';

export async function listUnitHolds(): Promise<UnitHold[]> {
  const { data, error } = await supabase
    .from('unit_holds')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  return data;
}

/** Marks every hold that ran out as expired. Returns how many were released. */
export async function expireUnitHolds(): Promise<number> {
  const { data, error } = await supabase.rpc('expire_unit_holds');
  if (error) throw error;
  return typeof data === 'number' ? data : 0;
}

export async function createUnitHold(input: {
  unitId: string;
  hours: number;
  leadId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  note: string | null;
}): Promise<UnitHold> {
  const { data, error } = await supabase.rpc('create_unit_hold', {
    p_unit_id: input.unitId,
    p_hours: input.hours,
    p_lead_id: input.leadId,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_note: input.note,
  });
  if (error) throw error;
  return data;
}

export async function releaseUnitHold(id: string): Promise<UnitHold> {
  const { data, error } = await supabase.rpc('release_unit_hold', { p_hold_id: id });
  if (error) throw error;
  return data;
}
