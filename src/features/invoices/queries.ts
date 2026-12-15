import { useQuery } from '@tanstack/react-query';
import { getInvoiceById, listInvoiceLines, listInvoices } from './api';

export const invoicesKeys = {
  all: ['invoices'] as const,
  detail: (id: string) => ['invoices', id] as const,
  lines: (id: string) => ['invoices', id, 'lines'] as const,
};

export function useInvoicesQuery() {
  return useQuery({
    queryKey: invoicesKeys.all,
    queryFn: listInvoices,
  });
}

export function useInvoiceQuery(id: string | undefined) {
  return useQuery({
    queryKey: invoicesKeys.detail(id ?? ''),
    queryFn: () => getInvoiceById(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useInvoiceLinesQuery(id: string | undefined) {
  return useQuery({
    queryKey: invoicesKeys.lines(id ?? ''),
    queryFn: () => listInvoiceLines(id ?? ''),
    enabled: Boolean(id),
  });
}
