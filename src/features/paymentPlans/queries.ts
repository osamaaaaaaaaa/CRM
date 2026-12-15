import { useQuery } from '@tanstack/react-query';
import { getPaymentPlanByDeal, listDealInvoices, listInstallments } from './api';

export const paymentPlansKeys = {
  all: ['payment_plans'] as const,
  byDeal: (dealId: string) => ['payment_plans', 'deal', dealId] as const,
  installments: (planId: string) => ['payment_plans', planId, 'installments'] as const,
  dealInvoices: (dealId: string) => ['payment_plans', 'deal', dealId, 'invoices'] as const,
};

export function usePaymentPlanQuery(dealId: string | undefined) {
  return useQuery({
    queryKey: paymentPlansKeys.byDeal(dealId ?? ''),
    queryFn: () => getPaymentPlanByDeal(dealId ?? ''),
    enabled: Boolean(dealId),
  });
}

export function useInstallmentsQuery(planId: string | null | undefined) {
  return useQuery({
    queryKey: paymentPlansKeys.installments(planId ?? ''),
    queryFn: () => listInstallments(planId ?? ''),
    enabled: Boolean(planId),
  });
}

export function useDealInvoicesQuery(dealId: string | undefined) {
  return useQuery({
    queryKey: paymentPlansKeys.dealInvoices(dealId ?? ''),
    queryFn: () => listDealInvoices(dealId ?? ''),
    enabled: Boolean(dealId),
  });
}
