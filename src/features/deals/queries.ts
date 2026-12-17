import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  ensureAndListStages,
  getDealById,
  listDeals,
  listDealsPage,
  type DealListParams,
} from './api';

export const dealsKeys = {
  all: ['deals'] as const,
  detail: (id: string) => ['deals', id] as const,
  stages: ['pipeline_stages'] as const,
};

export function useStagesQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: dealsKeys.stages,
    queryFn: ensureAndListStages,
    enabled: options.enabled ?? true,
  });
}

export function useDealsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: dealsKeys.all,
    queryFn: listDeals,
    enabled: options.enabled ?? true,
  });
}

export function useDealsPageQuery(params: DealListParams) {
  return useServerPage(['deals', 'page', params], () => listDealsPage(params));
}

export function useDealQuery(id: string | undefined) {
  return useQuery({
    queryKey: dealsKeys.detail(id ?? ''),
    queryFn: () => getDealById(id ?? ''),
    enabled: Boolean(id),
  });
}
