import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type { UnitHold } from './types';

export const HOLD_SORTS = ['expires_at', 'created_at', 'customer_name'] as const;
export type HoldSort = (typeof HOLD_SORTS)[number];
export type HoldScope = 'active' | 'finished';

export interface HoldListParams {
  page: number;
  pageSize: number;
  sort: HoldSort;
  dir: SortDir;
  search: string;
  scope: HoldScope;
}

/**
 * A hold is active while it is still `active` and has not run out; everything else is
 * history. The two scopes are the two tabs, and the database decides both.
 */
function applyScope<
  T extends {
    or: (filter: string) => T;
    eq: (col: string, value: string) => T;
    gt: (col: string, value: string) => T;
    lte: (col: string, value: string) => T;
  },
>(query: T, scope: HoldScope, now: string): T {
  if (scope === 'active') {
    return query.eq('status', 'active').gt('expires_at', now);
  }
  return query.or(`status.neq.active,expires_at.lte.${now}`);
}

/** A hold with the unit label the row shows, embedded so the list needs no side lookup. */
export interface HoldRow extends UnitHold {
  unit: { id: string; code: string; unit_type: string } | null;
}

export async function listUnitHoldsPage(params: HoldListParams): Promise<Page<HoldRow>> {
  const now = new Date().toISOString();
  let query = supabase
    .from('unit_holds')
    .select('*, unit:units!unit_id(id,code,unit_type)', { count: 'exact' });
  query = applyScope(query, params.scope, now);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['customer_name', 'customer_phone'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  // The generated types carry no relationship for unit_holds (its foreign keys are composite),
  // so the embed is typed as an error even though PostgREST resolves it. Asserted once here.
  return { rows: (data ?? []) as unknown as HoldRow[], total: count ?? 0 };
}

/** How many holds sit in each tab, counted by the server. */
export async function countUnitHoldsByScope(): Promise<Record<HoldScope, number>> {
  const now = new Date().toISOString();
  const active = supabase
    .from('unit_holds')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active')
    .gt('expires_at', now);
  const finished = supabase
    .from('unit_holds')
    .select('id', { count: 'exact', head: true })
    .or(`status.neq.active,expires_at.lte.${now}`);
  const [activeResult, finishedResult] = await Promise.all([active, finished]);
  if (activeResult.error) throw activeResult.error;
  if (finishedResult.error) throw finishedResult.error;
  return { active: activeResult.count ?? 0, finished: finishedResult.count ?? 0 };
}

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
