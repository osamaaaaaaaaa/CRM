import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteTarget, listForecastDeals, listTargets, saveTarget } from './api';
import { forecastSnapshot } from './snapshot';
import { callRpc, isMissingFunctionError } from '../../lib/rpc';
import type { SalesTargetInsert } from './types';

export const forecastKeys = {
  deals: ['forecast', 'deals'] as const,
  targets: (monthKey: string) => ['forecast', 'targets', monthKey] as const,
};

export function useForecastDealsQuery() {
  return useQuery({
    queryKey: forecastKeys.deals,
    queryFn: listForecastDeals,
    staleTime: 60_000,
  });
}

export function useForecastSnapshotQuery(fromKey: string, toKey: string) {
  return useQuery({
    queryKey: ['forecast', 'snapshot', fromKey, toKey],
    queryFn: () => forecastSnapshot(fromKey, toKey),
  });
}

export interface CollectedInRange {
  paidCount: number;
  collectedMinor: number;
}

/**
 * Money collected inside the range, counted on the invoice's paid_at by the database.
 *
 * Null when the function's migration has not been applied yet: the screen then shows a dash
 * for that one tile instead of failing, and starts printing the real figure as soon as the
 * function exists. A sum over the loaded page is never the fallback.
 */
export function useCollectedInRangeQuery(fromIso: string, toIso: string) {
  return useQuery({
    queryKey: ['forecast', 'collected', fromIso, toIso],
    queryFn: async (): Promise<CollectedInRange | null> => {
      try {
        return await callRpc<CollectedInRange>('collected_in_range', {
          p_from: fromIso,
          p_to: toIso,
        });
      } catch (error) {
        if (isMissingFunctionError(error)) return null;
        throw error;
      }
    },
  });
}

export function useMonthTargetsQuery(monthKey: string, fromKey: string, toKey: string) {
  return useQuery({
    queryKey: forecastKeys.targets(monthKey),
    queryFn: () => listTargets(fromKey, toKey),
  });
}

export function useSaveTargetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SalesTargetInsert) => saveTarget(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['forecast', 'targets'] });
    },
  });
}

export function useDeleteTargetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTarget(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['forecast', 'targets'] });
    },
  });
}
