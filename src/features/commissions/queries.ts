import { useQuery } from '@tanstack/react-query';
import {
  commissionByAgent,
  commissionByProject,
  commissionTotals,
  getCommissionForDeal,
  listCommissionRows,
  listDealsWithoutCommission,
} from './api';
import type { CommissionFilters } from './types';

export const commissionsKeys = {
  all: ['commissions'] as const,
  rows: (filters: CommissionFilters, page: number, pageSize: number) =>
    ['commissions', 'rows', filters, page, pageSize] as const,
  totals: (filters: CommissionFilters) => ['commissions', 'totals', filters] as const,
  byAgent: (filters: CommissionFilters) => ['commissions', 'by_agent', filters] as const,
  byProject: (filters: CommissionFilters) => ['commissions', 'by_project', filters] as const,
  forDeal: (dealId: string) => ['commissions', 'deal', dealId] as const,
  pickerDeals: ['commissions', 'picker_deals'] as const,
};

export function useCommissionRowsQuery(filters: CommissionFilters, page: number, pageSize: number) {
  return useQuery({
    queryKey: commissionsKeys.rows(filters, page, pageSize),
    queryFn: () => listCommissionRows(filters, page, pageSize),
  });
}

export function useCommissionTotalsQuery(filters: CommissionFilters) {
  return useQuery({
    queryKey: commissionsKeys.totals(filters),
    queryFn: () => commissionTotals(filters),
  });
}

export function useCommissionByAgentQuery(filters: CommissionFilters) {
  return useQuery({
    queryKey: commissionsKeys.byAgent(filters),
    queryFn: () => commissionByAgent(filters),
  });
}

export function useCommissionByProjectQuery(filters: CommissionFilters) {
  return useQuery({
    queryKey: commissionsKeys.byProject(filters),
    queryFn: () => commissionByProject(filters),
  });
}

export function useDealCommissionQuery(dealId: string | undefined) {
  return useQuery({
    queryKey: commissionsKeys.forDeal(dealId ?? ''),
    queryFn: () => getCommissionForDeal(dealId ?? ''),
    enabled: Boolean(dealId),
  });
}

export function useDealsWithoutCommissionQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: commissionsKeys.pickerDeals,
    queryFn: listDealsWithoutCommission,
    enabled: options.enabled ?? true,
  });
}
