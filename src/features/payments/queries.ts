import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { invoicesKeys } from '../invoices/queries';
import { listInvoicePayments, listPaymentsForInvoice } from './api';
import { paidByInvoice } from './state';

export const paymentsKeys = {
  all: ['invoice_payments'] as const,
  byInvoice: (invoiceId: string) => ['invoice_payments', 'invoice', invoiceId] as const,
};

export function useInvoicePaymentsQuery() {
  return useQuery({
    queryKey: paymentsKeys.all,
    queryFn: listInvoicePayments,
  });
}

export function useInvoicePaymentsForInvoiceQuery(invoiceId: string | undefined) {
  return useQuery({
    queryKey: paymentsKeys.byInvoice(invoiceId ?? ''),
    queryFn: () => listPaymentsForInvoice(invoiceId ?? ''),
    enabled: Boolean(invoiceId),
  });
}

/** Invoice id -> paid total, ready for the balance arithmetic. */
export function usePaidTotals() {
  const paymentsQuery = useInvoicePaymentsQuery();
  const totals = useMemo(() => paidByInvoice(paymentsQuery.data ?? []), [paymentsQuery.data]);
  return { paymentsQuery, totals };
}

/** The query keys a write to a receipt has to refresh. */
export const paymentsInvalidation = {
  all: paymentsKeys.all,
  invoices: invoicesKeys.all,
};
