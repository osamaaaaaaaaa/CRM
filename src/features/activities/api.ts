import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import { addCairoDays, cairoDayStart } from '../reminders/schedule';
import type { Activity, ActivityInsert, ActivityUpdate } from './types';

export const ACTIVITY_SORTS = ['due_at', 'created_at', 'priority', 'subject'] as const;
export type ActivitySort = (typeof ACTIVITY_SORTS)[number];
export type ActivityTab = 'all' | 'pending' | 'today' | 'overdue' | 'upcoming' | 'completed';

export interface ActivityListParams {
  page: number;
  pageSize: number;
  sort: ActivitySort;
  dir: SortDir;
  search: string;
  kind?: string;
  tab: ActivityTab;
  /** Only rows that carry a due date (the reminders screen). */
  dueOnly?: boolean;
}

/** A task row with the names of the record it hangs off, embedded so the list needs no lookups. */
export interface ActivityRow extends Activity {
  lead: { id: string; name: string } | null;
  deal: { id: string; title: string } | null;
  contact: { id: string; name: string } | null;
  company: { id: string; name: string } | null;
}

const SELECT =
  '*, lead:leads!lead_id(id,name), deal:deals!deal_id(id,title), contact:contacts!contact_id(id,name), company:companies!company_id(id,name)';

/** The tab is a window on the same table, decided by the database. */
export function activityTabFilter(tab: ActivityTab): { gte?: string; lt?: string } | null {
  const now = new Date();
  const todayStart = cairoDayStart(now).toISOString();
  const tomorrowStart = addCairoDays(now, 1).toISOString();
  if (tab === 'today') return { gte: todayStart, lt: tomorrowStart };
  if (tab === 'overdue') return { lt: todayStart };
  if (tab === 'upcoming') return { gte: tomorrowStart };
  return null;
}

export async function listActivitiesPage(params: ActivityListParams): Promise<Page<ActivityRow>> {
  let query = supabase.from('activities').select(SELECT, { count: 'exact' });
  if (
    params.tab === 'pending' ||
    params.tab === 'today' ||
    params.tab === 'overdue' ||
    params.tab === 'upcoming'
  ) {
    query = query.is('completed_at', null);
  }
  if (params.tab === 'completed') query = query.not('completed_at', 'is', null);
  const window = activityTabFilter(params.tab);
  if (window?.gte) query = query.gte('due_at', window.gte);
  if (window?.lt) query = query.lt('due_at', window.lt);
  if (params.kind) query = query.eq('kind', params.kind);
  if (params.dueOnly) query = query.not('due_at', 'is', null);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['subject', 'description'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  // The generated types carry no relationship for activities (composite foreign keys), so the
  // embeds are typed as errors even though PostgREST resolves them. Asserted once, here.
  return { rows: (data ?? []) as unknown as ActivityRow[], total: count ?? 0 };
}

/** The number on each tab, counted by the server for the same windows the lists use. */
export async function countActivitiesByTab(
  options: { dueOnly?: boolean } = {}
): Promise<Record<ActivityTab, number>> {
  const tabs: ActivityTab[] = ['all', 'pending', 'today', 'overdue', 'upcoming', 'completed'];
  const results = await Promise.all(
    tabs.map(async (tab) => {
      let query = supabase.from('activities').select('id', { count: 'exact', head: true });
      if (tab === 'pending' || tab === 'today' || tab === 'overdue' || tab === 'upcoming') {
        query = query.is('completed_at', null);
      }
      if (tab === 'completed') query = query.not('completed_at', 'is', null);
      const window = activityTabFilter(tab);
      if (window?.gte) query = query.gte('due_at', window.gte);
      if (window?.lt) query = query.lt('due_at', window.lt);
      if (options.dueOnly) query = query.not('due_at', 'is', null);
      const { count, error } = await query;
      if (error) throw error;
      return [tab, count ?? 0] as const;
    })
  );
  return Object.fromEntries(results) as Record<ActivityTab, number>;
}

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

/**
 * `id` may be set by the caller: a comment that carries a recording stores the audio under
 * the comment's id before the row exists, so the row has to be inserted with that same id.
 */
export async function createActivity(input: ActivityInsert & { id?: string }): Promise<Activity> {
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
