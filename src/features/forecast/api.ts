import { supabase } from '../../lib/supabase';
import type { ForecastDeal, SalesTarget, SalesTargetInsert } from './types';

/**
 * PostgREST answers at most 1000 rows per request, so the forecast reads the tenant's deals
 * page by page until a short page arrives, ordered by `created_at` then `id` so the pages stay
 * stable. The reports loader does the same for its own, narrower column set.
 */
const PAGE_SIZE = 1000;

const DEAL_COLUMNS = 'id, title, stage_id, owner_id, amount_minor, created_at, expected_close_date';

export async function listForecastDeals(): Promise<ForecastDeal[]> {
  const rows: ForecastDeal[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('deals')
      .select(DEAL_COLUMNS)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

/** Every target whose month falls inside `[fromKey, toKey]`, both `yyyy-mm-dd`. */
export async function listTargets(fromKey: string, toKey: string): Promise<SalesTarget[]> {
  const { data, error } = await supabase
    .from('sales_targets')
    .select('*')
    .gte('period_start', fromKey)
    .lte('period_start', toKey)
    .order('period_start', { ascending: true });
  if (error) throw error;
  return data;
}

/**
 * Set one person's target for one month. The row is unique on (tenant, user, month), so this
 * is an upsert: a second save edits the same row instead of adding a second target that would
 * be counted twice. Tenant and author come from the column defaults, never from here.
 */
export async function saveTarget(input: SalesTargetInsert): Promise<SalesTarget> {
  const { data, error } = await supabase
    .from('sales_targets')
    .upsert(input, { onConflict: 'tenant_id,user_id,period_start' })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteTarget(id: string): Promise<void> {
  const { error } = await supabase.from('sales_targets').delete().eq('id', id);
  if (error) throw error;
}
