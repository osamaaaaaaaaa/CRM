import { useQuery } from '@tanstack/react-query';
import { getQuotationById, listQuotationLines, listQuotations } from './api';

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
