import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type { Unit, UnitInsert, UnitPhoto, UnitUpdate } from './types';

export const UNIT_SORTS = ['code', 'price_minor', 'area_sqm', 'status', 'created_at'] as const;
export type UnitSort = (typeof UNIT_SORTS)[number];

export interface UnitListParams {
  page: number;
  pageSize: number;
  sort: UnitSort;
  dir: SortDir;
  search: string;
  projectId?: string;
  status?: string;
  unitType?: string;
  minArea?: number | null;
  maxArea?: number | null;
  minPriceMinor?: number | null;
  maxPriceMinor?: number | null;
}

/** One page of units, filtered and ordered by the database. */
export async function listUnitsPage(params: UnitListParams): Promise<Page<Unit>> {
  let query = supabase.from('units').select('*', { count: 'exact' });
  if (params.projectId) query = query.eq('project_id', params.projectId);
  if (params.status) query = query.eq('status', params.status);
  if (params.unitType) query = query.eq('unit_type', params.unitType);
  if (params.minArea !== null && params.minArea !== undefined) {
    query = query.gte('area_sqm', params.minArea);
  }
  if (params.maxArea !== null && params.maxArea !== undefined) {
    query = query.lte('area_sqm', params.maxArea);
  }
  if (params.minPriceMinor !== null && params.minPriceMinor !== undefined) {
    query = query.gte('price_minor', params.minPriceMinor);
  }
  if (params.maxPriceMinor !== null && params.maxPriceMinor !== undefined) {
    query = query.lte('price_minor', params.maxPriceMinor);
  }
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['code', 'floor', 'building'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function listUnits(): Promise<Unit[]> {
  const { data, error } = await supabase
    .from('units')
    .select('*')
    .order('code', { ascending: true })
    .limit(500);
  if (error) throw error;
  return data;
}

/**
 * The tiles above the units list: how many units the current filter holds, and how they split
 * by status. Five exact head counts against the same filters, so the numbers cover the whole
 * result and not the page that happens to be loaded.
 */
export async function countUnitsForFilters(
  params: Omit<UnitListParams, 'page' | 'pageSize' | 'sort' | 'dir' | 'status'>
): Promise<{
  total: number;
  available: number;
  reserved: number;
  contracted: number;
  sold: number;
}> {
  const statuses = ['available', 'reserved', 'contracted', 'sold'] as const;
  const build = (status?: string) => {
    let query = supabase.from('units').select('id', { count: 'exact', head: true });
    if (params.projectId) query = query.eq('project_id', params.projectId);
    if (params.unitType) query = query.eq('unit_type', params.unitType);
    if (status) query = query.eq('status', status);
    if (params.minArea !== null && params.minArea !== undefined)
      query = query.gte('area_sqm', params.minArea);
    if (params.maxArea !== null && params.maxArea !== undefined)
      query = query.lte('area_sqm', params.maxArea);
    if (params.minPriceMinor !== null && params.minPriceMinor !== undefined)
      query = query.gte('price_minor', params.minPriceMinor);
    if (params.maxPriceMinor !== null && params.maxPriceMinor !== undefined)
      query = query.lte('price_minor', params.maxPriceMinor);
    const term = params.search.trim();
    if (term) query = query.or(orSearch(['code', 'floor', 'building'], term));
    return query;
  };
  const [total, ...byStatus] = await Promise.all([
    build(),
    ...statuses.map((status) => build(status)),
  ]);
  const read = (result: { count: number | null; error: unknown }): number => {
    if (result.error) throw result.error;
    return result.count ?? 0;
  };
  return {
    total: read(total),
    available: read(byStatus[0]!),
    reserved: read(byStatus[1]!),
    contracted: read(byStatus[2]!),
    sold: read(byStatus[3]!),
  };
}

export async function getUnitById(id: string): Promise<Unit | null> {
  const { data, error } = await supabase.from('units').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createUnit(input: UnitInsert): Promise<Unit> {
  const { data, error } = await supabase.from('units').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateUnit(id: string, patch: UnitUpdate): Promise<Unit> {
  const { data, error } = await supabase
    .from('units')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteUnit(id: string): Promise<void> {
  const { error } = await supabase.from('units').delete().eq('id', id);
  if (error) throw error;
}

export async function listUnitPhotos(): Promise<UnitPhoto[]> {
  const { data, error } = await supabase
    .from('unit_photos')
    .select('*')
    .order('position', { ascending: true })
    .limit(1000);
  if (error) throw error;
  return data;
}

export async function addUnitPhoto(input: {
  unit_id: string;
  path: string;
  position: number;
}): Promise<UnitPhoto> {
  const { data, error } = await supabase.from('unit_photos').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function deleteUnitPhoto(id: string): Promise<void> {
  const { error } = await supabase.from('unit_photos').delete().eq('id', id);
  if (error) throw error;
}
