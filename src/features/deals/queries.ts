import { useQuery } from '@tanstack/react-query';
import { ensureAndListStages, getDealById, listDeals } from './api';

export const dealsKeys = {
  all: ['deals'] as const,
  detail: (id: string) => ['deals', id] as const,
  stages: ['pipeline_stages'] as const,
};

export function useStagesQuery() {
  return useQuery({
    queryKey: dealsKeys.stages,
    queryFn: ensureAndListStages,
  });
}

export function useDealsQuery() {
  return useQuery({
    queryKey: dealsKeys.all,
    queryFn: listDeals,
  });
}

export function useDealQuery(id: string | undefined) {
  return useQuery({
    queryKey: dealsKeys.detail(id ?? ''),
    queryFn: () => getDealById(id ?? ''),
    enabled: Boolean(id),
  });
}
