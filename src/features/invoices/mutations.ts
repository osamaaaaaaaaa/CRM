import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createInvoice, deleteInvoice, updateInvoice, updateInvoiceStatus } from './api';
import { invoicesKeys } from './queries';
import type { InvoiceInput, InvoiceStatus } from './types';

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
    mutationFn: ({ id, status }: { id: string; status: InvoiceStatus }) =>
      updateInvoiceStatus(id, status),
    onSuccess: (invoice) => {
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.detail(invoice.id) });
    },
  });
}

export function useDeleteInvoiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteInvoice(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
    },
  });
}
