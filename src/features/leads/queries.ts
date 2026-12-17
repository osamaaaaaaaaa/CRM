import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import { getLeadById, leadsTotals, listLeads, listLeadsPage, type LeadListParams } from './api';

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

export function useLeadsPageQuery(params: LeadListParams) {
  return useServerPage(['leads', 'page', params], () => listLeadsPage(params));
}

export function useLeadsTotalsQuery() {
  return useQuery({ queryKey: ['leads', 'totals'], queryFn: leadsTotals });
}

export function useLeadQuery(id: string | undefined) {
  return useQuery({
    queryKey: leadsKeys.detail(id ?? ''),
    queryFn: () => getLeadById(id ?? ''),
    enabled: Boolean(id),
  });
}
