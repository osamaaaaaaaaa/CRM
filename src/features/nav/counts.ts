import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import { addCairoDays } from '../reminders/schedule';

export interface NavCounts {
  leads: number;
  deals: number;
  openTasks: number;
  dueReminders: number;
  /** The three money screens in the rail, counted here so no screen loads a list to count it. */
  quotations: number;
  invoices: number;
  collections: number;
}

/**
 * The four badges in the sidebar.
 *
 * They used to come from four full list queries (200 rows each) that the shell fetched on
 * every screen just to call `.length`, so a tenant with 1,500 leads saw "200" and the shell
 * paid for four list requests before the page could start. These are exact head counts: no
 * rows travel, and the number is the tenant's real one.
 */
export async function navCounts(): Promise<NavCounts> {
  const dueBefore = addCairoDays(new Date(), 1).toISOString();

  const leads = supabase.from('leads').select('id', { count: 'exact', head: true });
  const deals = supabase.from('deals').select('id', { count: 'exact', head: true });
  const openTasks = supabase
    .from('activities')
    .select('id', { count: 'exact', head: true })
    .is('completed_at', null);
  const dueReminders = supabase
    .from('activities')
    .select('id', { count: 'exact', head: true })
    .is('completed_at', null)
    .not('due_at', 'is', null)
    .lt('due_at', dueBefore);

  const quotations = supabase.from('quotations').select('id', { count: 'exact', head: true });
  const invoices = supabase.from('invoices').select('id', { count: 'exact', head: true });
  const collections = supabase
    .from('invoices')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'sent');

  const [
    leadsResult,
    dealsResult,
    tasksResult,
    remindersResult,
    quotationsResult,
    invoicesResult,
    collectionsResult,
  ] = await Promise.all([
    leads,
    deals,
    openTasks,
    dueReminders,
    quotations,
    invoices,
    collections,
  ]);

  for (const result of [
    leadsResult,
    dealsResult,
    tasksResult,
    remindersResult,
    quotationsResult,
    invoicesResult,
    collectionsResult,
  ]) {
    if (result.error) throw result.error;
  }

  return {
    leads: leadsResult.count ?? 0,
    deals: dealsResult.count ?? 0,
    openTasks: tasksResult.count ?? 0,
    dueReminders: remindersResult.count ?? 0,
    quotations: quotationsResult.count ?? 0,
    invoices: invoicesResult.count ?? 0,
    collections: collectionsResult.count ?? 0,
  };
}

export function useNavCountsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['nav', 'counts'],
    queryFn: navCounts,
    enabled: options.enabled ?? true,
    staleTime: 60_000,
  });
}

export interface DashboardSnapshot {
  leads: number;
  deals: number;
  contacts: number;
  companies: number;
  units: number;
  availableUnits: number;
  visitsUpcoming: number;
  openTasks: number;
  openValueMinor: number;
  weightedMinor: number;
  wonValueMinor: number;
  lostValueMinor: number;
  outstandingMinor: number;
}

/**
 * The dashboard and the deals header read their money totals here. They are sums, and sums
 * cannot be asked for over REST on this project, so they come from `dashboard_snapshot`.
 */
export async function dashboardSnapshot(today: string): Promise<DashboardSnapshot> {
  return callRpc<DashboardSnapshot>('dashboard_snapshot', { p_today: today });
}

export function useDashboardSnapshotQuery(today: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['nav', 'dashboard_snapshot', today],
    queryFn: () => dashboardSnapshot(today),
    enabled: options.enabled ?? true,
    staleTime: 60_000,
  });
}
