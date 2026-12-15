import { supabase } from '../../lib/supabase';
import type { Broker, BrokerInsert } from './types';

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
