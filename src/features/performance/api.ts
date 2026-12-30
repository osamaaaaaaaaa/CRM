import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import type { Activity } from '../activities/types';
import type { Deal } from '../deals/types';
import type { Lead } from '../leads/types';
import type { TeamPerformancePayload } from './types';
import { buildPerformancePayload } from './fallback';

/**
 * The month, counted by the database.
 *
 * One call instead of a count per member per number: the screen shows seven figures for each
 * person, and asking for them one at a time would be dozens of requests that still could not
 * say when a member last did anything.
 */
export async function loadTeamPerformance(
  fromKey: string,
  toKey: string,
  todayKey: string
): Promise<TeamPerformancePayload> {
  return callRpc<TeamPerformancePayload>('team_performance', {
    p_from: fromKey,
    p_to: toKey,
    p_today: todayKey,
  });
}

/** The member's own leads, most recently touched first. Bounded: this is a page, not a list. */
export async function listMemberLeads(userId: string, limit = 12): Promise<Lead[]> {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  // Phase-1 lead columns are not in the generated types yet (see leads/types).
  return data as Lead[];
}

/** The member's deals, most recently touched first. */
export async function listMemberDeals(userId: string, limit = 12): Promise<Deal[]> {
  const { data, error } = await supabase
    .from('deals')
    .select('*')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

/** What the member did, newest first. */
export async function listMemberWork(userId: string, limit = 20): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('assigned_to', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

/** The member's follow-ups that are still open and past their date. */
export async function listMemberLateFollowups(
  userId: string,
  nowIso: string,
  limit = 20
): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('assigned_to', userId)
    .is('completed_at', null)
    .not('due_at', 'is', null)
    .lt('due_at', nowIso)
    .order('due_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  return data;
}

/** The page size for the fallback reads: one request per thousand rows, no more. */
const FALLBACK_PAGE = 1000;
/** A ceiling so a runaway tenant cannot turn one screen into a hundred requests. */
const FALLBACK_MAX_PAGES = 20;

async function pageAll<T>(fetchPage: (from: number, to: number) => Promise<T[]>): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < FALLBACK_MAX_PAGES; page += 1) {
    const from = page * FALLBACK_PAGE;
    const batch = await fetchPage(from, from + FALLBACK_PAGE - 1);
    rows.push(...batch);
    if (batch.length < FALLBACK_PAGE) break;
  }
  return rows;
}

/**
 * The same numbers, read straight from the tables.
 *
 * Used only when `team_performance` is not deployed on the project. Every read takes the
 * window it needs and the columns it uses: leads only ever need an owner and an update time,
 * deals an owner, a stage, an amount and two timestamps. The arithmetic itself lives in
 * `fallback.ts`, so this function is only I/O and both paths share one set of definitions.
 */
export async function loadTeamPerformanceFromTables(
  fromKey: string,
  toKey: string,
  todayKey: string
): Promise<TeamPerformancePayload> {
  const [year, month] = toKey.split('-').map(Number);
  const historyStart = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1 - 5, 1))
    .toISOString()
    .slice(0, 10);
  const historyEnd = new Date(Date.UTC(year ?? 1970, month ?? 1, 0)).toISOString().slice(0, 10);

  const [membersRes, stagesRes, leads, activities, deals, targetsRes] = await Promise.all([
    supabase.from('memberships').select('user_id').eq('status', 'active'),
    supabase.from('pipeline_stages').select('id,is_won,is_lost'),
    pageAll(async (from, to) => {
      const { data, error } = await supabase
        .from('leads')
        .select('id,owner_id,created_at,updated_at')
        .not('owner_id', 'is', null)
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw error;
      return data ?? [];
    }),
    pageAll(async (from, to) => {
      const { data, error } = await supabase
        .from('activities')
        .select('assigned_to,lead_id,due_at,completed_at,created_at')
        .not('assigned_to', 'is', null)
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw error;
      return data ?? [];
    }),
    pageAll(async (from, to) => {
      const { data, error } = await supabase
        .from('deals')
        .select('id,title,owner_id,lead_id,stage_id,amount_minor,created_at,updated_at')
        .not('owner_id', 'is', null)
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw error;
      return data ?? [];
    }),
    supabase
      .from('sales_targets')
      .select('user_id,period_start,target_minor')
      .gte('period_start', historyStart)
      .lte('period_start', historyEnd),
  ]);

  if (membersRes.error) throw membersRes.error;
  if (stagesRes.error) throw stagesRes.error;
  if (targetsRes.error) throw targetsRes.error;

  return buildPerformancePayload({
    memberIds: (membersRes.data ?? []).map((row) => row.user_id),
    leads,
    activities,
    deals,
    stages: stagesRes.data ?? [],
    targets: targetsRes.data ?? [],
    fromKey,
    toKey,
    todayKey,
  });
}
