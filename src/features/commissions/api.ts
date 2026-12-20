import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import type { Page } from '../../lib/paging';
import type {
  CommissionAgentSummary,
  CommissionFilters,
  CommissionProjectSummary,
  CommissionRow,
  CommissionTotals,
  DealCommission,
} from './types';

/** The RPCs take the first day of the month; the filter speaks `YYYY-MM`. */
export function monthToDate(month: string): string | null {
  return /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : null;
}

function filterArgs(filters: CommissionFilters) {
  return {
    p_month: monthToDate(filters.month),
    p_agent: filters.agentId || null,
    p_project: filters.projectId || null,
  };
}

export async function listCommissionRows(
  filters: CommissionFilters,
  page: number,
  pageSize: number
): Promise<Page<CommissionRow>> {
  const rows = await callRpc<CommissionRow[]>('commission_rows', {
    ...filterArgs(filters),
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  return { rows, total: Number(rows[0]?.total_count ?? 0) };
}

export async function commissionTotals(filters: CommissionFilters): Promise<CommissionTotals> {
  const rows = await callRpc<CommissionTotals[]>('commission_totals', filterArgs(filters));
  return rows[0] ?? { expected_minor: 0, due_minor: 0, paid_minor: 0, deals_count: 0 };
}

export async function commissionByAgent(
  filters: CommissionFilters
): Promise<CommissionAgentSummary[]> {
  return callRpc<CommissionAgentSummary[]>('commission_by_agent', {
    p_month: monthToDate(filters.month),
    p_project: filters.projectId || null,
  });
}

export async function commissionByProject(
  filters: CommissionFilters
): Promise<CommissionProjectSummary[]> {
  return callRpc<CommissionProjectSummary[]>('commission_by_project', {
    p_month: monthToDate(filters.month),
    p_agent: filters.agentId || null,
  });
}

export async function getCommissionForDeal(dealId: string): Promise<DealCommission | null> {
  const { data, error } = await supabase
    .from('deal_commissions')
    .select('*')
    .eq('deal_id', dealId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export interface CommissionInput {
  deal_id: string;
  project_id: string | null;
  rate_bp: number | null;
  status?: 'expected' | 'due' | 'paid';
  due_date?: string | null;
  paid_date?: string | null;
  reference?: string | null;
  notes?: string | null;
}

export async function createCommission(input: CommissionInput): Promise<DealCommission> {
  const { data, error } = await supabase
    .from('deal_commissions')
    .insert({
      deal_id: input.deal_id,
      project_id: input.project_id,
      rate_bp: input.rate_bp,
      status: input.status ?? 'expected',
      due_date: input.due_date ?? null,
      paid_date: input.paid_date ?? null,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function updateCommission(
  id: string,
  patch: Partial<CommissionInput>
): Promise<DealCommission> {
  const { data, error } = await supabase
    .from('deal_commissions')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function saveCommissionShares(
  commissionId: string,
  shares: readonly { agentId: string; shareBp: number }[]
): Promise<void> {
  await callRpc<void>('set_commission_shares', {
    p_commission_id: commissionId,
    p_agent_ids: shares.map((share) => share.agentId),
    p_share_bps: shares.map((share) => share.shareBp),
  });
}

export interface DealPickerRow {
  id: string;
  title: string;
  amount_minor: number;
  owner_id: string | null;
}

/** Deals that do not carry a commission yet, for the new-commission picker. */
export async function listDealsWithoutCommission(): Promise<DealPickerRow[]> {
  const { data: deals, error } = await supabase
    .from('deals')
    .select('id,title,amount_minor,owner_id')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw error;

  const { data: taken, error: takenError } = await supabase
    .from('deal_commissions')
    .select('deal_id')
    .limit(1000);
  if (takenError) throw takenError;

  const used = new Set((taken ?? []).map((row) => row.deal_id));
  return (deals ?? []).filter((deal) => !used.has(deal.id));
}

/** The stored note on one commission, for a sheet opened from a row that does not carry it. */
export async function fetchCommissionNotes(id: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('deal_commissions')
    .select('notes')
    .eq('id', id)
    .maybeSingle();
  // A row the caller cannot read leaves the field empty; the sheet only writes a note the
  // person typed, so an unreadable note is never replaced with null.
  if (error) return null;
  return data?.notes ?? null;
}

interface CommissionRowJoin {
  id: string;
  deal_id: string;
  project_id: string | null;
  rate_bp: number;
  base_minor: number;
  expected_minor: number | null;
  status: string;
  due_date: string | null;
  paid_date: string | null;
  reference: string | null;
  notes: string | null;
  deals: { title: string } | null;
  projects: { name: string } | null;
  commission_shares: Array<{
    id: string;
    agent_id: string;
    share_bp: number;
    amount_minor: number;
  }> | null;
}

/**
 * One commission, in the same shape `commission_rows()` returns, for a deep link from the
 * alerts list. The list RPC has no by-id filter, and the alert only carries the commission id,
 * so the row is read directly; RLS decides who may see it.
 */
export async function fetchCommissionRow(id: string): Promise<CommissionRow> {
  const { data, error } = await supabase
    .from('deal_commissions')
    .select(
      'id, deal_id, project_id, rate_bp, base_minor, expected_minor, status, due_date, paid_date, reference, notes, deals(title), projects(name), commission_shares(id, agent_id, share_bp, amount_minor)'
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  const row = data as unknown as CommissionRowJoin | null;
  if (!row) throw new Error('commission_not_found');

  const shares = (row.commission_shares ?? []).map((share) => ({
    id: share.id,
    agent_id: share.agent_id,
    share_bp: share.share_bp,
    amount_minor: share.amount_minor,
  }));

  return {
    id: row.id,
    deal_id: row.deal_id,
    deal_title: row.deals?.title ?? '',
    project_id: row.project_id,
    project_name: row.projects?.name ?? null,
    rate_bp: row.rate_bp,
    base_minor: row.base_minor,
    expected_minor: row.expected_minor ?? 0,
    status: row.status as CommissionRow['status'],
    due_date: row.due_date,
    paid_date: row.paid_date,
    reference: row.reference,
    notes: row.notes,
    shares,
    total_count: 1,
  };
}
