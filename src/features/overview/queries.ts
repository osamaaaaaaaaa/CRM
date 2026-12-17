import { useQuery } from '@tanstack/react-query';
import {
  countOverdueActivities,
  dashboardDealTotals,
  dashboardSnapshot,
  leadStatusCounts,
  reportDaily,
} from './api';

export function useDashboardSnapshotQuery(today: string) {
  return useQuery({
    queryKey: ['overview', 'snapshot', today],
    queryFn: () => dashboardSnapshot(today),
  });
}

export function useLeadStatusCountsQuery() {
  return useQuery({ queryKey: ['overview', 'lead_status_counts'], queryFn: leadStatusCounts });
}

export function useDashboardDealTotalsQuery() {
  return useQuery({ queryKey: ['overview', 'deal_totals'], queryFn: dashboardDealTotals });
}

export function useReportDailyQuery(fromIso: string, toIso: string) {
  return useQuery({
    queryKey: ['overview', 'report_daily', fromIso, toIso],
    queryFn: () => reportDaily(fromIso, toIso),
  });
}

export function useOverdueActivitiesCountQuery(nowIso: string, enabled: boolean) {
  return useQuery({
    queryKey: ['overview', 'overdue_activities', nowIso],
    queryFn: () => countOverdueActivities(nowIso),
    enabled,
  });
}
