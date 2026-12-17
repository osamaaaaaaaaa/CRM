import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  getProjectById,
  listProjects,
  listProjectsPage,
  projectUnitCounts,
  projectUnitStats,
  type ProjectListParams,
} from './api';

export const projectsKeys = {
  all: ['projects'] as const,
  page: (params: ProjectListParams) => ['projects', 'page', params] as const,
  detail: (id: string) => ['projects', id] as const,
  unitStats: (ids: string[]) => ['projects', 'unit_stats', ids] as const,
};

export function useProjectsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: projectsKeys.all,
    queryFn: listProjects,
    enabled: options.enabled ?? true,
  });
}

/** The picker vocabulary: every project, bounded. Not the list screen's query. */
export function useProjectsPageQuery(params: ProjectListParams) {
  return useServerPage(projectsKeys.page(params), () => listProjectsPage(params));
}

/** Unit rollups for the projects on screen. */
export function useProjectUnitStatsQuery(projectIds: string[]) {
  return useQuery({
    queryKey: projectsKeys.unitStats(projectIds),
    queryFn: () => projectUnitStats(projectIds),
    enabled: projectIds.length > 0,
  });
}

export function useProjectUnitCountsQuery(projectId: string | undefined) {
  return useQuery({
    queryKey: [...projectsKeys.detail(projectId ?? ''), 'unit_counts'],
    queryFn: () => projectUnitCounts(projectId ?? ''),
    enabled: Boolean(projectId),
  });
}

export function useProjectQuery(id: string | undefined) {
  return useQuery({
    queryKey: projectsKeys.detail(id ?? ''),
    queryFn: () => getProjectById(id ?? ''),
    enabled: Boolean(id),
  });
}
