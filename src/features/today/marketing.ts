/**
 * What the marketing desk's النهاردة reads.
 *
 * The screen answers four questions about the entry side of the funnel, and every one of them is
 * a question about leads that have already arrived: how many came in today and from where, which
 * of them nobody owns yet, which of them are still untouched after three days, and which sources
 * turn into won work. There is no new table and no new function behind this: the leads table
 * carries the source, the owner, the status and the dates, and the reads below are bounded so a
 * brokerage with thousands of leads never downloads the lot to draw six rows.
 *
 * "Untouched" is read from `status`: `log_lead_contact()` flips a lead from `new` to `contacted`
 * the moment somebody logs a call, so a lead that is still `new` three days after it arrived is a
 * lead nobody worked. An edit that fixes a phone number does not make it worked, which is why the
 * definition is the status and not `updated_at`.
 */
import { supabase } from '../../lib/supabase';
import { cairoDayStart } from '../reminders/schedule';
import { summariseEntries, type LeadFact, type MarketingSummary } from './marketingSummary';

/** How far back "conversion per source" looks. Long enough to hold a sales cycle, short enough to notice a change. */
export const MARKETING_HISTORY_DAYS = 90;
/** A lead that is still new this many days after it arrived was entered and then forgotten. */
export const QUIET_DAYS = 3;

const HISTORY_LIMIT = 2000;
const LIST_ROWS = 6;

export interface MarketingLeadRow {
  id: string;
  name: string;
  source: string | null;
  createdAt: string;
}

export interface MarketingToday {
  summary: MarketingSummary;
  unowned: { count: number; rows: MarketingLeadRow[] };
  quiet: { count: number; rows: MarketingLeadRow[] };
}

export async function loadMarketingToday(now: Date): Promise<MarketingToday> {
  const dayStart = cairoDayStart(now);
  const windowStart = new Date(now.getTime() - MARKETING_HISTORY_DAYS * 86_400_000);
  const quietCutoff = new Date(now.getTime() - QUIET_DAYS * 86_400_000);

  const [history, unowned, quiet] = await Promise.all([
    supabase
      .from('leads')
      .select('source,status,created_at')
      .gte('created_at', windowStart.toISOString())
      .limit(HISTORY_LIMIT),
    supabase
      .from('leads')
      .select('id,name,source,created_at', { count: 'exact' })
      .is('owner_id', null)
      .is('converted_contact_id', null)
      .order('created_at', { ascending: false })
      .limit(LIST_ROWS),
    supabase
      .from('leads')
      .select('id,name,source,created_at', { count: 'exact' })
      .eq('status', 'new')
      .lte('created_at', quietCutoff.toISOString())
      .order('created_at', { ascending: true })
      .limit(LIST_ROWS),
  ]);

  if (history.error) throw history.error;
  if (unowned.error) throw unowned.error;
  if (quiet.error) throw quiet.error;

  const facts: LeadFact[] = history.data;
  const truncated = facts.length >= HISTORY_LIMIT;

  return {
    summary: summariseEntries(facts, dayStart, MARKETING_HISTORY_DAYS, truncated),
    unowned: {
      count: unowned.count ?? unowned.data.length,
      rows: unowned.data.map(toRow),
    },
    quiet: {
      count: quiet.count ?? quiet.data.length,
      rows: quiet.data.map(toRow),
    },
  };
}

function toRow(row: {
  id: string;
  name: string;
  source: string | null;
  created_at: string;
}): MarketingLeadRow {
  return { id: row.id, name: row.name, source: row.source, createdAt: row.created_at };
}
