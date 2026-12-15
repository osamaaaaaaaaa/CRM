import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invoicesKeys } from '../invoices/queries';
import {
  createPaymentPlan,
  deletePaymentPlan,
  issueInstallmentInvoices,
  replacePaymentPlan,
} from './api';
import { paymentPlansKeys } from './queries';
import type { PaymentPlanInput } from './types';

function usePlanInvalidator() {
  const queryClient = useQueryClient();
  return (dealId: string) => {
    void queryClient.invalidateQueries({ queryKey: paymentPlansKeys.all });
    void queryClient.invalidateQueries({ queryKey: invoicesKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['deals'] });
    void queryClient.invalidateQueries({ queryKey: paymentPlansKeys.byDeal(dealId) });
  };
}

export function useCreatePaymentPlanMutation(dealId: string) {
  const invalidate = usePlanInvalidator();
  return useMutation({
    mutationFn: (input: PaymentPlanInput) => createPaymentPlan(dealId, input),
    onSuccess: () => invalidate(dealId),
  });
}

export function useReplacePaymentPlanMutation(dealId: string) {
  const invalidate = usePlanInvalidator();
  return useMutation({
    mutationFn: ({ planId, input }: { planId: string; input: PaymentPlanInput }) =>
      replacePaymentPlan(planId, input),
    onSuccess: () => invalidate(dealId),
  });
}

export function useIssueInstallmentInvoicesMutation(dealId: string) {
  const invalidate = usePlanInvalidator();
  return useMutation({
    mutationFn: ({ planId, horizonDays }: { planId: string; horizonDays: number }) =>
      issueInstallmentInvoices(planId, horizonDays),
    onSuccess: () => invalidate(dealId),
  });
}

export function useDeletePaymentPlanMutation(dealId: string) {
  const invalidate = usePlanInvalidator();
  return useMutation({
    mutationFn: (planId: string) => deletePaymentPlan(planId),
    onSuccess: () => invalidate(dealId),
  });
}
