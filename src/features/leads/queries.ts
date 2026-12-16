import { useQuery } from '@tanstack/react-query';
import { getLeadById, listLeads } from './api';

export const leadsKeys = {
  all: ['leads'] as const,
  detail: (id: string) => ['leads', id] as const,
};

export function useLeadsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: leadsKeys.all,
    queryFn: listLeads,
    enabled: options.enabled ?? true,
  });
}

export function useLeadQuery(id: string | undefined) {
  return useQuery({
    queryKey: leadsKeys.detail(id ?? ''),
    queryFn: () => getLeadById(id ?? ''),
    enabled: Boolean(id),
  });
}
