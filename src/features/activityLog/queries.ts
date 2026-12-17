import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import type { PageSize, SortDir } from '../../lib/paging';
import {
  ACTIVITY_LOG_PAGE_SIZE,
  listActivityActors,
  listActivityLog,
  listActivityLogPage,
} from './api';
import type { ActivityLogFilters } from './types';

export const activityLogKeys = {
  all: ['activity-log'] as const,
  list: (filters: ActivityLogFilters) =>
    [
      'activity-log',
      filters.actorId ?? 'all',
      filters.table ?? 'all',
      filters.from,
      filters.to,
    ] as const,
  actors: ['activity-log', 'actors'] as const,
};

export function useActivityLogQuery(filters: ActivityLogFilters, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: activityLogKeys.list(filters),
    queryFn: ({ pageParam }) => listActivityLog(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastOffset) =>
      lastPage.length < ACTIVITY_LOG_PAGE_SIZE ? undefined : lastOffset + ACTIVITY_LOG_PAGE_SIZE,
    enabled,
  });
}

export function useActivityLogPageQuery(
  filters: ActivityLogFilters,
  page: number,
  pageSize: PageSize,
  dir: SortDir,
  enabled: boolean
) {
  return useServerPage(
    ['activity-log', 'page', filters, page, pageSize, dir],
    () => listActivityLogPage(filters, page, pageSize, dir),
    { enabled }
  );
}

export function useActivityActorsQuery(enabled: boolean) {
  return useQuery({
    queryKey: activityLogKeys.actors,
    queryFn: listActivityActors,
    enabled,
  });
}
