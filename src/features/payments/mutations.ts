import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invoicesKeys } from '../invoices/queries';
import { deletePayment, recordPayment } from './api';
import { paymentsKeys } from './queries';
import type { PaymentInput } from './types';

/**
 * Recording a receipt changes the invoice too: its status and paid date are derived from the
 * payments, so both caches are refreshed together. Anything else that shows money — the
 * collections screen, the forecast — reads the same payment list, which is invalidated here.
 */
function useInvalidatePayments() {
  const queryClient = useQueryClient();
  return (invoiceId: string) => {
    void queryClient.invalidateQueries({ queryKey: paymentsKeys.all });
    void queryClient.invalidateQueries({ queryKey: paymentsKeys.byInvoice(invoiceId) });
    void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
    void queryClient.invalidateQueries({ queryKey: invoicesKeys.detail(invoiceId) });
  };
}

export function useRecordPaymentMutation() {
  const invalidate = useInvalidatePayments();
  return useMutation({
    mutationFn: (input: PaymentInput) => recordPayment(input),
    onSuccess: (payment) => invalidate(payment.invoice_id),
  });
}

export function useDeletePaymentMutation() {
  const invalidate = useInvalidatePayments();
  return useMutation({
    mutationFn: ({ id, invoiceId }: { id: string; invoiceId: string }) =>
      deletePayment(id).then(() => invoiceId),
    onSuccess: (invoiceId) => invalidate(invoiceId),
  });
}
