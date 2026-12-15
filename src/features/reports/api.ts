import { supabase } from '../../lib/supabase';
import type { ReportDealRow, ReportLeadRow } from './types';

/**
 * PostgREST answers at most 1000 rows per request, so a report that must count
 * every record reads page by page until a short page arrives. Ordering by
 * `created_at` then `id` keeps the pages stable.
 */
const PAGE_SIZE = 1000;

const LEAD_COLUMNS = 'id, status, source, created_at, amount_minor, converted_contact_id';
const DEAL_COLUMNS = 'id, stage_id, lead_id, amount_minor, created_at';

async function listAllLeads(): Promise<ReportLeadRow[]> {
  const rows: ReportLeadRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('leads')
      .select(LEAD_COLUMNS)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

async function listAllDeals(): Promise<ReportDealRow[]> {
  const rows: ReportDealRow[] = [];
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

export interface ReportRows {
  leads: ReportLeadRow[];
  deals: ReportDealRow[];
}

export async function loadReportRows(): Promise<ReportRows> {
  const [leads, deals] = await Promise.all([listAllLeads(), listAllDeals()]);
  return { leads, deals };
}
