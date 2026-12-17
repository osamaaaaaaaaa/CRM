import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  countQuotationsByTab,
  getQuotationById,
  listQuotationLines,
  listQuotations,
  listQuotationsPage,
  quotationTotals,
  type QuotationListParams,
} from './api';

export const quotationsKeys = {
  all: ['quotations'] as const,
  detail: (id: string) => ['quotations', id] as const,
  lines: (id: string) => ['quotations', id, 'lines'] as const,
};

export function useQuotationsQuery() {
  return useQuery({
    queryKey: quotationsKeys.all,
    queryFn: listQuotations,
  });
}

export function useQuotationsPageQuery(params: QuotationListParams) {
  return useServerPage(['quotations', 'page', params], () => listQuotationsPage(params));
}

export function useQuotationTabCountsQuery() {
  return useQuery({ queryKey: ['quotations', 'tab_counts'], queryFn: countQuotationsByTab });
}

export function useQuotationTotalsQuery(today: string) {
  return useQuery({
    queryKey: ['quotations', 'totals', today],
    queryFn: () => quotationTotals(today),
  });
}

export function useQuotationQuery(id: string | undefined) {
  return useQuery({
    queryKey: quotationsKeys.detail(id ?? ''),
    queryFn: () => getQuotationById(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useQuotationLinesQuery(id: string | undefined) {
  return useQuery({
    queryKey: quotationsKeys.lines(id ?? ''),
    queryFn: () => listQuotationLines(id ?? ''),
    enabled: Boolean(id),
  });
}
