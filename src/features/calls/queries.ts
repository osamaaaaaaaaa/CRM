import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  countCallsByStatus,
  fetchRepPerformance,
  getCall,
  listCalls,
  listCallsForTarget,
  listCallsPage,
  type CallListParams,
} from './api';
import type { CallTarget } from './types';

export const callsKeys = {
  all: ['call_recordings'] as const,
  list: (ownerId: string | null) => ['call_recordings', 'list', ownerId ?? 'all'] as const,
  forTarget: (kind: string, id: string) => ['call_recordings', kind, id] as const,
  detail: (id: string) => ['call_recordings', 'detail', id] as const,
  performance: (from: string, to: string) => ['call_recordings', 'performance', from, to] as const,
};

export function useCallsForTargetQuery(target: CallTarget | null) {
  return useQuery({
    queryKey: callsKeys.forTarget(target?.kind ?? '', target?.id ?? ''),
    queryFn: () => listCallsForTarget(target as CallTarget),
    enabled: Boolean(target),
  });
}

export function useCallsQuery(ownerId: string | null = null) {
  return useQuery({
    queryKey: callsKeys.list(ownerId),
    queryFn: () => listCalls({ ownerId }),
  });
}

export function useCallsPageQuery(params: CallListParams) {
  return useServerPage(['call_recordings', 'page', params], () => listCallsPage(params));
}

export function useCallStatusCountsQuery(ownerId: string) {
  return useQuery({
    queryKey: ['call_recordings', 'status_counts', ownerId],
    queryFn: () => countCallsByStatus(ownerId),
  });
}

export function useCallQuery(id: string | undefined) {
  return useQuery({
    queryKey: callsKeys.detail(id ?? ''),
    queryFn: () => getCall(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useRepPerformanceQuery(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: callsKeys.performance(from, to),
    queryFn: () => fetchRepPerformance(from, to),
    enabled,
  });
}
