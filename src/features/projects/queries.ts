import { useQuery } from '@tanstack/react-query';
import { getProjectById, listProjects } from './api';

export const projectsKeys = {
  all: ['projects'] as const,
  detail: (id: string) => ['projects', id] as const,
};

export function useProjectsQuery() {
  return useQuery({
    queryKey: projectsKeys.all,
    queryFn: listProjects,
  });
}

export function useProjectQuery(id: string | undefined) {
  return useQuery({
    queryKey: projectsKeys.detail(id ?? ''),
    queryFn: () => getProjectById(id ?? ''),
    enabled: Boolean(id),
  });
}
