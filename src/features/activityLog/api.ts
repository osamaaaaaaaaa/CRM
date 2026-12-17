import { supabase } from '../../lib/supabase';
import { rangeFor, type Page, type SortDir } from '../../lib/paging';
import { fromCairoWallClock } from '../reminders/schedule';
import type { ActivityLogActor, ActivityLogFilters, ActivityLogRow } from './types';

/** One page of the log. The screen asks for the next one only when the last came back full. */
export const ACTIVITY_LOG_PAGE_SIZE = 40;

function cairoDayStart(day: string): string | null {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return null;
  return fromCairoWallClock({ year, month, day: date, hour: 0, minute: 0 }).toISOString();
}

function cairoDayEnd(day: string): string | null {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return null;
  return fromCairoWallClock({ year, month, day: date, hour: 23, minute: 59 }).toISOString();
}

/**
 * The newest entries first. The role check is the policy's: an owner or admin of the tenant
 * reads the log, everybody else reads nothing at all.
 */
export async function listActivityLog(
  filters: ActivityLogFilters,
  offset: number
): Promise<ActivityLogRow[]> {
  let query = supabase
    .from('activity_log')
    .select('*')
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + ACTIVITY_LOG_PAGE_SIZE - 1);

  if (filters.actorId) query = query.eq('actor_id', filters.actorId);
  if (filters.table) query = query.eq('table_name', filters.table);

  const from = cairoDayStart(filters.from);
  if (from) query = query.gte('occurred_at', from);

  const to = cairoDayEnd(filters.to);
  if (to) query = query.lte('occurred_at', to);

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/**
 * One page of the log with the tenant's real total.
 *
 * The screen used to load more on a button and print how many rows it happened to have, so
 * nobody could tell how big the log was. The count now comes from the server for the same
 * filters, and the page size is the list's own.
 */
export async function listActivityLogPage(
  filters: ActivityLogFilters,
  page: number,
  pageSize: number,
  dir: SortDir
): Promise<Page<ActivityLogRow>> {
  let query = supabase.from('activity_log').select('*', { count: 'exact' });
  if (filters.actorId) query = query.eq('actor_id', filters.actorId);
  if (filters.table) query = query.eq('table_name', filters.table);
  const from = cairoDayStart(filters.from);
  if (from) query = query.gte('occurred_at', from);
  const to = cairoDayEnd(filters.to);
  if (to) query = query.lte('occurred_at', to);
  const { from: start, to: end } = rangeFor(page, pageSize);
  const { data, error, count } = await query
    .order('occurred_at', { ascending: dir === 'asc' })
    .order('id', { ascending: dir === 'asc' })
    .range(start, end);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

/** Everybody who has written something in this tenant, for the person filter. */
export async function listActivityActors(): Promise<ActivityLogActor[]> {
  const { data, error } = await supabase.rpc('activity_log_actors');
  if (error) throw error;
  return data;
}
