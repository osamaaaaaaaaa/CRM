import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import { callRpc } from '../../lib/rpc';
import type { ConvertLeadParams, Lead, LeadInsert, LeadUpdate } from './types';

/**
 * The whole lead vocabulary, for pickers and for the automation runner. The list screen pages
 * its own query; this is a bounded fetch for screens that need the set, not a list.
 */
export async function listLeads(): Promise<Lead[]> {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data as Lead[];
}

export const LEAD_SORTS = [
  'name',
  'status',
  'priority',
  'amount_minor',
  'next_follow_up_at',
  'created_at',
] as const;
export type LeadSort = (typeof LEAD_SORTS)[number];

export interface LeadListParams {
  page: number;
  pageSize: number;
  sort: LeadSort;
  dir: SortDir;
  search: string;
  status?: string;
  priority?: string;
  source?: string;
  heat?: string;
}

/** One page of leads, filtered and ordered by the database. */
export async function listLeadsPage(params: LeadListParams): Promise<Page<Lead>> {
  let query = supabase.from('leads').select('*', { count: 'exact' });
  if (params.status) query = query.eq('status', params.status);
  if (params.priority) query = query.eq('priority', params.priority);
  if (params.source) query = query.eq('source', params.source);
  // heat is a phase-1 column not yet in the generated types; the cast is the
  // documented boundary until db:types runs against a migrated database.
  if (params.heat) query = query.eq('heat' as never, params.heat);
  const term = params.search.trim();
  if (term)
    query = query.or(
      orSearch(
        ['name', 'company_name', 'phone', 'email', 'campaign_name', 'interested_developer'],
        term
      )
    );
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: (data ?? []) as Lead[], total: count ?? 0 };
}

export interface LeadsTotals {
  total: number;
  newCount: number;
  qualifiedCount: number;
  potentialMinor: number;
}

/**
 * The four figures on the leads strip, counted and summed by the database
 * (`leads_totals`). A sum cannot be asked for over REST on this project, and a total
 * computed from the loaded page would describe the page, not the tenant.
 */
export async function leadsTotals(): Promise<LeadsTotals> {
  const result = await callRpc<LeadsTotals>('leads_totals');
  return {
    total: Number(result.total ?? 0),
    newCount: Number(result.newCount ?? 0),
    qualifiedCount: Number(result.qualifiedCount ?? 0),
    potentialMinor: Number(result.potentialMinor ?? 0),
  };
}

export async function getLeadById(id: string): Promise<Lead | null> {
  const { data, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Lead | null;
}

export async function createLead(input: LeadInsert): Promise<Lead> {
  const { data, error } = await supabase
    .from('leads')
    .insert(input as never)
    .select('*')
    .single();
  if (error) throw error;
  return data as Lead;
}

export async function updateLead(id: string, patch: LeadUpdate): Promise<Lead> {
  const { data, error } = await supabase
    .from('leads')
    .update(patch as never)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data as Lead;
}

export async function deleteLead(id: string): Promise<void> {
  const { error } = await supabase.from('leads').delete().eq('id', id);
  if (error) throw error;
}

export async function convertLeadToContact(params: ConvertLeadParams): Promise<string> {
  const { data, error } = await supabase.rpc('convert_lead_to_contact', {
    p_lead_id: params.leadId,
    p_create_company: params.createCompany,
    p_create_deal: params.createDeal,
    p_deal_title: params.dealTitle,
    p_deal_amount_minor: params.dealAmountMinor,
  });

  if (error) throw error;
  return data;
}
