import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import { callRpc } from '../../lib/rpc';
import type { Company, CompanyInsert, CompanyUpdate } from './types';

/** Every company, for the pickers that need the whole vocabulary. */
export async function listCompanies(): Promise<Company[]> {
  const { data, error } = await supabase
    .from('companies')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return data;
}

export const COMPANY_SORTS = ['name', 'industry', 'city', 'created_at'] as const;
export type CompanySort = (typeof COMPANY_SORTS)[number];

export interface CompanyListParams {
  page: number;
  pageSize: number;
  sort: CompanySort;
  dir: SortDir;
  search: string;
  industry?: string;
}

/** One page of companies, filtered and ordered by the database. */
export async function listCompaniesPage(params: CompanyListParams): Promise<Page<Company>> {
  let query = supabase.from('companies').select('*', { count: 'exact' });
  if (params.industry) query = query.eq('industry', params.industry);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['name', 'city', 'phone', 'tax_number'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export interface CompanyDealTotal {
  company_id: string;
  deals_count: number;
  total_minor: number;
}

/**
 * Each company's deal count and value, added up by the database (`company_deal_totals`) for
 * the companies on the page.
 */
export async function companyDealTotals(companyIds: string[]): Promise<CompanyDealTotal[]> {
  if (companyIds.length === 0) return [];
  return callRpc<CompanyDealTotal[]>('company_deal_totals', { p_company_ids: companyIds });
}

export async function getCompanyById(id: string): Promise<Company | null> {
  const { data, error } = await supabase.from('companies').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createCompany(input: CompanyInsert): Promise<Company> {
  const { data, error } = await supabase.from('companies').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateCompany(id: string, patch: CompanyUpdate): Promise<Company> {
  const { data, error } = await supabase
    .from('companies')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteCompany(id: string): Promise<void> {
  const { error } = await supabase.from('companies').delete().eq('id', id);
  if (error) throw error;
}
