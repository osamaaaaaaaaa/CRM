import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invoicesKeys } from '../invoices/queries';
import {
  convertQuotationToInvoice,
  createQuotation,
  deleteQuotation,
  updateQuotation,
  updateQuotationStatus,
} from './api';
import { quotationsKeys } from './queries';
import type { QuotationInput, QuotationStatus } from './types';

export function useCreateQuotationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: QuotationInput) => createQuotation(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.all });
    },
  });
}

export function useUpdateQuotationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: QuotationInput }) =>
      updateQuotation(id, input),
    onSuccess: (quotation) => {
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.all });
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.detail(quotation.id) });
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.lines(quotation.id) });
    },
  });
}

export function useUpdateQuotationStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: QuotationStatus }) =>
      updateQuotationStatus(id, status),
    onSuccess: (quotation) => {
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.all });
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.detail(quotation.id) });
    },
  });
}

/**
 * Converting writes an invoice as well as the quotation, so both lists are refreshed: the
 * invoice list gains a row and the quotation gains its invoice link.
 */
export function useConvertQuotationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (quotationId: string) => convertQuotationToInvoice(quotationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.all });
      void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
    },
  });
}

export function useDeleteQuotationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteQuotation(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: quotationsKeys.all });
    },
  });
}
