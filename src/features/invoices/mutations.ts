import { useMutation, useQueryClient } from '@tanstack/react-query';

import { createInvoice, updateInvoice, updateInvoiceStatus, voidInvoice } from './api';
import { invoicesKeys } from './queries';
import { paymentsKeys } from '../payments/queries';
import type { InvoiceInput } from './types';

export function useCreateInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: InvoiceInput) => createInvoice(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
    },
  });
}

export function useUpdateInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: InvoiceInput }) => updateInvoice(id, input),
    onSuccess: (invoice) => {
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.detail(invoice.id) });
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.lines(invoice.id) });
    },
  });
}

export function useUpdateInvoiceStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'draft' | 'sent' }) =>
      updateInvoiceStatus(id, status),
    onSuccess: (invoice) => {
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.detail(invoice.id) });
    },
  });
}

/** Cancelling keeps the row and its number, so only the lists have to be refreshed. */
export function useVoidInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => voidInvoice(id, reason),
    onSuccess: (invoice) => {
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.detail(invoice.id) });
      void queryClient.invalidateQueries({ queryKey: paymentsKeys.all });
    },
  });
}
