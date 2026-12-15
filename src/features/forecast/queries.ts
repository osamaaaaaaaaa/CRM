import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteTarget, listForecastDeals, listTargets, saveTarget } from './api';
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
