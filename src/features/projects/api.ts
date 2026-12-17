import { supabase } from '../../lib/supabase';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import { callRpc } from '../../lib/rpc';
import type { Project, ProjectInsert, ProjectUpdate } from './types';

export const PROJECT_SORTS = ['name', 'developer', 'location', 'start_date', 'created_at'] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];

export interface ProjectListParams {
  page: number;
  pageSize: number;
  sort: ProjectSort;
  dir: SortDir;
  search: string;
}

export async function listProjectsPage(params: ProjectListParams): Promise<Page<Project>> {
  let query = supabase.from('projects').select('*', { count: 'exact' });
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['name', 'developer', 'location'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

/** Unit rollup for one project, in the shape the stat tiles and the cards read. */
export interface ProjectUnitStats {
  project_id: string;
  total_count: number;
  available_count: number;
  reserved_count: number;
  contracted_count: number;
  sold_count: number;
  min_price_minor: number | null;
  max_price_minor: number | null;
}

function toStats(row: ProjectUnitStats, projectId: string): ProjectUnitStats {
  return {
    project_id: projectId,
    total_count: Number(row.total_count ?? 0),
    available_count: Number(row.available_count ?? 0),
    reserved_count: Number(row.reserved_count ?? 0),
    contracted_count: Number(row.contracted_count ?? 0),
    sold_count: Number(row.sold_count ?? 0),
    min_price_minor: row.min_price_minor === null ? null : Number(row.min_price_minor),
    max_price_minor: row.max_price_minor === null ? null : Number(row.max_price_minor),
  };
}

/**
 * Unit counts and price range per project, counted by the database (`project_unit_stats`).
 *
 * The projects screens used to count a capped list of units in the browser, which reads a
 * wrong number the moment a project holds more rows than the cap.
 */
export async function projectUnitStats(projectIds: string[]): Promise<ProjectUnitStats[]> {
  if (projectIds.length === 0) return [];
  const rows = await callRpc<ProjectUnitStats[]>('project_unit_stats', {
    p_project_ids: projectIds,
  });
  return rows.map((row) => toStats(row, row.project_id));
}

/** The tiles on one project's own page. */
export async function projectUnitCounts(projectId: string): Promise<ProjectUnitStats> {
  const rows = await callRpc<ProjectUnitStats[]>('project_unit_stats', {
    p_project_ids: [projectId],
  });
  const row = rows[0];
  return row
    ? toStats(row, projectId)
    : {
        project_id: projectId,
        total_count: 0,
        available_count: 0,
        reserved_count: 0,
        contracted_count: 0,
        sold_count: 0,
        min_price_minor: null,
        max_price_minor: null,
      };
}

/**
 * Every project, for the pickers that need the whole vocabulary (a unit's project, a
 * quotation's project). Projects are a short list by nature; the *list screen* pages its own
 * query and counts units in the database, it does not read this.
 */
export async function listProjects(): Promise<Project[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return data;
}

export async function getProjectById(id: string): Promise<Project | null> {
  const { data, error } = await supabase.from('projects').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createProject(input: ProjectInsert): Promise<Project> {
  const { data, error } = await supabase.from('projects').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateProject(id: string, patch: ProjectUpdate): Promise<Project> {
  const { data, error } = await supabase
    .from('projects')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw error;
}
