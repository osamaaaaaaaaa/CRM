import { useQuery } from '@tanstack/react-query';
import { getActivityById, listActivities } from './api';

export const activitiesKeys = {
  all: ['activities'] as const,
  detail: (id: string) => ['activities', id] as const,
};

export function useActivitiesQuery() {
  return useQuery({
    queryKey: activitiesKeys.all,
    queryFn: listActivities,
  });
}

export function useActivityQuery(id: string | undefined) {
  return useQuery({
    queryKey: activitiesKeys.detail(id ?? ''),
    queryFn: () => getActivityById(id ?? ''),
    enabled: Boolean(id),
  });
}
