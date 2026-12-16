import { useQuery } from '@tanstack/react-query';
import { loadReportRows } from './api';

export const reportsKeys = {
  rows: ['reports', 'rows'] as const,
};

/** One read of every lead and deal in the tenant, shared by the reports page and the dashboard. */
export function useReportRowsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: reportsKeys.rows,
    queryFn: loadReportRows,
    staleTime: 60_000,
    enabled: options.enabled ?? true,
  });
}
