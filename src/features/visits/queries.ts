import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  countUnitVisitsByTab,
  listUnitVisitsForReports,
  listUnitVisitsPage,
  type VisitListParams,
} from './api';

export const visitsKeys = {
  all: ['unit_visits'] as const,
  page: (params: VisitListParams) => ['unit_visits', 'page', params] as const,
  counts: ['unit_visits', 'counts'] as const,
};

export function useUnitVisitsQuery(params: VisitListParams, options: { enabled?: boolean } = {}) {
  return useServerPage(visitsKeys.page(params), () => listUnitVisitsPage(params), {
    enabled: options.enabled,
  });
}

/**
 * The chain's visits screen reads the whole list in the browser (it buckets today, upcoming and
 * past itself). Kept while that screen is ported onto the paged query, so nothing it does today
 * is lost in the merge.
 */
export function useUnitVisitsListQuery() {
  return useQuery({ queryKey: [...visitsKeys.all, 'list'], queryFn: listUnitVisitsForReports });
}

/** Every visit a report aggregates over (capped; a chart cannot be paged). */
export function useUnitVisitsForReportsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...visitsKeys.all, 'report'],
    queryFn: listUnitVisitsForReports,
    enabled: options.enabled ?? true,
  });
}

/** The number on each tab, counted by the server for the same windows the lists use. */
export function useVisitTabCounts(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: visitsKeys.counts,
    queryFn: countUnitVisitsByTab,
    enabled: options.enabled ?? true,
  });
}
