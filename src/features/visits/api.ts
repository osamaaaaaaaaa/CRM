import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import { cairoDayStart, addCairoDays } from '../reminders/schedule';
import type { UnitVisit, UnitVisitInsert } from './types';

export type VisitTab = 'today' | 'upcoming' | 'past';

export const VISIT_SORTS = ['scheduled_at', 'status', 'title', 'created_at'] as const;
export type VisitSort = (typeof VISIT_SORTS)[number];

export interface VisitListParams {
  tab: VisitTab;
  page: number;
  pageSize: number;
  sort: VisitSort;
  dir: SortDir;
  search: string;
  status?: string;
  projectId?: string;
  leadId?: string;
}

/** A visit row with the two names the row shows, embedded so the list needs no side lookups. */
export interface VisitRow extends UnitVisit {
  lead: { id: string; name: string } | null;
  unit: { id: string; code: string; project_id: string } | null;
  /**
   * The one instant this row is filtered, sorted and printed by: the mirrored activity's
   * due_at, or the stored column when the visit has no activity. Computed by the
   * `unit_visits_effective` view so all three use the same expression.
   */
  effective_scheduled_at?: string;
}

/**
 * The three tabs are three time windows on the same column, so the server can count and
 * page each one without the client ever holding the other two. "Today" is the Cairo
 * calendar day, the same day the reminders screen uses.
 */
export function visitWindow(tab: VisitTab, now: Date): { gte?: string; lt?: string } {
  const todayStart = cairoDayStart(now);
  const tomorrowStart = addCairoDays(now, 1);
  if (tab === 'today') {
    return { gte: todayStart.toISOString(), lt: tomorrowStart.toISOString() };
  }
  if (tab === 'upcoming') return { gte: tomorrowStart.toISOString() };
  return { lt: todayStart.toISOString() };
}

const SELECT = '*, lead:leads(id,name), unit:units(id,code,project_id)';

/** Which relation the list reads: the effective view when it exists, the table until then. */
let source: 'view' | 'table' | null = null;

async function visitSource(): Promise<'view' | 'table'> {
  if (source) return source;
  // The view is not in the generated types until they are regenerated, so the probe casts once.
  const probe = await supabase
    .from('unit_visits_effective' as 'unit_visits')
    .select('id')
    .limit(1);
  source = probe.error ? 'table' : 'view';
  return source;
}

/** The column the window, the sort and the printed row all use. */
function timeColumn(from: 'view' | 'table'): string {
  return from === 'view' ? 'effective_scheduled_at' : 'scheduled_at';
}

export async function listUnitVisitsPage(params: VisitListParams): Promise<Page<VisitRow>> {
  const source = await visitSource();
  const column = timeColumn(source);
  const window = visitWindow(params.tab, new Date());
  const table = source === 'view' ? 'unit_visits_effective' : 'unit_visits';
  let query = supabase.from(table as 'unit_visits').select(SELECT, { count: 'exact' });
  if (window.gte) query = query.gte(column, window.gte);
  if (window.lt) query = query.lt(column, window.lt);
  if (params.status) query = query.eq('status', params.status);
  if (params.leadId) query = query.eq('lead_id', params.leadId);
  if (params.projectId) query = query.eq('unit.project_id', params.projectId);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['title', 'notes'], term));

  const range = rangeFor(params.page, params.pageSize);
  const ascending = params.dir === 'asc';
  // The past tab reads best newest first; the upcoming tabs earliest first. The URL decides,
  // and the screen's default depends on the tab.
  const sortColumn = params.sort === 'scheduled_at' ? column : params.sort;
  const { data, error, count } = await query
    .order(sortColumn, { ascending, nullsFirst: false })
    .order('id', { ascending })
    .range(range.from, range.to);
  if (error) throw error;
  // The generated types carry no relationship for unit_visits (its foreign keys are
  // composite), so the two embeds above come back typed as a SelectQueryError even though
  // PostgREST resolves them. The shape is asserted once here, next to the select that
  // produces it, instead of at every call site.
  const rows = ((data ?? []) as unknown as VisitRow[]).map((row) => ({
    ...row,
    effective_scheduled_at: row.effective_scheduled_at ?? row.scheduled_at,
  }));
  return { rows, total: count ?? 0 };
}

/** How many visits sit in each tab. Three head requests, no rows. */
export async function countUnitVisitsByTab(): Promise<Record<VisitTab, number>> {
  const now = new Date();
  const source = await visitSource();
  const column = timeColumn(source);
  const table = source === 'view' ? 'unit_visits_effective' : 'unit_visits';
  const tabs: VisitTab[] = ['today', 'upcoming', 'past'];
  const results = await Promise.all(
    tabs.map(async (tab) => {
      const window = visitWindow(tab, now);
      let query = supabase
        .from(table as 'unit_visits')
        .select('id', { count: 'exact', head: true });
      if (window.gte) query = query.gte(column, window.gte);
      if (window.lt) query = query.lt(column, window.lt);
      const { count, error } = await query;
      if (error) throw error;
      return [tab, count ?? 0] as const;
    })
  );
  return Object.fromEntries(results) as Record<VisitTab, number>;
}

/**
 * The visits the reports aggregate over. A report is a chart, not a list: it reads a window
 * of rows and sums them, so this stays a capped fetch. Paging a chart would page the totals.
 */
export async function listUnitVisitsForReports(): Promise<UnitVisit[]> {
  const { data, error } = await supabase
    .from('unit_visits')
    .select('*')
    .order('scheduled_at', { ascending: false })
    .limit(2000);
  if (error) throw error;
  return data;
}

export async function createUnitVisit(input: UnitVisitInsert): Promise<UnitVisit> {
  const { data, error } = await supabase.from('unit_visits').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateUnitVisit(
  id: string,
  patch: Partial<UnitVisitInsert> & { completed_at?: string | null }
): Promise<UnitVisit> {
  const { data, error } = await supabase
    .from('unit_visits')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteUnitVisit(id: string): Promise<void> {
  const { error } = await supabase.from('unit_visits').delete().eq('id', id);
  if (error) throw error;
}
