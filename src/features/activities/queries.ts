import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  countActivitiesByTab,
  getActivityById,
  listActivities,
  listActivitiesPage,
  type ActivityListParams,
} from './api';

export const activitiesKeys = {
  all: ['activities'] as const,
  detail: (id: string) => ['activities', id] as const,
};

export function useActivitiesQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: activitiesKeys.all,
    queryFn: listActivities,
    enabled: options.enabled ?? true,
  });
}

export function useActivitiesPageQuery(params: ActivityListParams) {
  return useServerPage(['activities', 'page', params], () => listActivitiesPage(params));
}

export function useActivityTabCountsQuery(options: { dueOnly?: boolean } = {}) {
  return useQuery({
    queryKey: ['activities', 'tab_counts', options.dueOnly ?? false],
    queryFn: () => countActivitiesByTab(options),
  });
}

export function useActivityQuery(id: string | undefined) {
  return useQuery({
    queryKey: activitiesKeys.detail(id ?? ''),
    queryFn: () => getActivityById(id ?? ''),
    enabled: Boolean(id),
  });
}
