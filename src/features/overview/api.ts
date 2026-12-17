/**
 * The dashboard's numbers, summed by the database.
 *
 * Every figure here used to be added up in the browser from the deals, leads and activities
 * the page had loaded, which is a wrong number the moment a tenant has more rows than the
 * fetch cap. Each one now comes from a function the owner applied:
 *   dashboard_snapshot(today)     the tiles
 *   lead_status_counts()          the lead funnel
 *   dashboard_deal_totals()       the stage chart and the open / won deal counters
 *   report_daily(from, to)        the sparklines
 */
import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';

export interface DashboardSnapshot {
  deals: number;
  leads: number;
  units: number;
  contacts: number;
  companies: number;
  openTasks: number;
  weightedMinor: number;
  wonValueMinor: number;
  availableUnits: number;
  lostValueMinor: number;
  openValueMinor: number;
  visitsUpcoming: number;
  outstandingMinor: number;
}

export interface LeadStatusCounts {
  new: number;
  contacted: number;
  qualified: number;
  won: number;
  lost: number;
  total: number;
}

export interface DashboardDealTotals {
  dealCount: number;
  openCount: number;
  wonCount: number;
  lostCount: number;
  stages: Array<{
    stageId: string;
    count: number;
    totalMinor: number;
    weightedMinor: number;
    isWon: boolean;
    isLost: boolean;
  }>;
}

export interface ReportDay {
  day: string;
  leadsCreated: number;
  dealsCreated: number;
  openValueMinor: number;
  weightedMinor: number;
  wonValueMinor: number;
  tasksCompleted: number;
}

export function dashboardSnapshot(today: string): Promise<DashboardSnapshot> {
  return callRpc<DashboardSnapshot>('dashboard_snapshot', { p_today: today });
}

export function leadStatusCounts(): Promise<LeadStatusCounts> {
  return callRpc<LeadStatusCounts>('lead_status_counts', {});
}

export function dashboardDealTotals(): Promise<DashboardDealTotals> {
  return callRpc<DashboardDealTotals>('dashboard_deal_totals', {});
}

/** One row per Cairo day, already counted. */
export async function reportDaily(fromIso: string, toIso: string): Promise<ReportDay[]> {
  const rows = await callRpc<ReportDay[]>('report_daily', { p_from: fromIso, p_to: toIso });
  return rows ?? [];
}

/**
 * Activities that are open and past their due moment, counted by the server.
 *
 * A head count with the same rule the screens use (`due_at` earlier than now, nothing recorded
 * as completed), so the badge is the tenant's real number and not the number of overdue rows
 * that happened to be in the loaded page.
 */
export async function countOverdueActivities(nowIso: string): Promise<number> {
  const { count, error } = await supabase
    .from('activities')
    .select('id', { count: 'exact', head: true })
    .is('completed_at', null)
    .lt('due_at', nowIso);
  if (error) throw error;
  return count ?? 0;
}
