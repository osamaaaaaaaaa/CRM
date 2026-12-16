import { useMutation, useQueryClient } from '@tanstack/react-query';
import { settingsKeys } from '../settings/api';
import {
  activateSubscription,
  rejectSubscriptionRequest,
  requestSubscriptionChange,
  savePlan,
  setSubscriptionStatus,
  type ActivationInput,
  type PlanSaveInput,
} from './api';
import { subscriptionKeys } from './queries';
import type { BillingInterval, PlanCode } from './types';

/** Every mutation here can change what the shell shows, so all of them refresh the same keys. */
function useSubscriptionInvalidator() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: subscriptionKeys.mine });
    void queryClient.invalidateQueries({ queryKey: subscriptionKeys.platformTenants });
    void queryClient.invalidateQueries({ queryKey: settingsKeys.tenant });
  };
}

export function useRequestSubscriptionMutation() {
  const invalidate = useSubscriptionInvalidator();
  return useMutation({
    mutationFn: ({
      planCode,
      interval,
      note,
    }: {
      planCode: PlanCode;
      interval: BillingInterval;
      note: string;
    }) => requestSubscriptionChange(planCode, interval, note),
    onSuccess: invalidate,
  });
}

export function useActivateSubscriptionMutation() {
  const invalidate = useSubscriptionInvalidator();
  return useMutation({
    mutationFn: (input: ActivationInput) => activateSubscription(input),
    onSuccess: invalidate,
  });
}

export function useSetSubscriptionStatusMutation() {
  const invalidate = useSubscriptionInvalidator();
  return useMutation({
    mutationFn: ({
      tenantId,
      status,
      note,
    }: {
      tenantId: string;
      status: 'past_due' | 'canceled';
      note: string;
    }) => setSubscriptionStatus(tenantId, status, note),
    onSuccess: invalidate,
  });
}

export function useRejectSubscriptionRequestMutation() {
  const invalidate = useSubscriptionInvalidator();
  return useMutation({
    mutationFn: ({ requestId, note }: { requestId: string; note: string }) =>
      rejectSubscriptionRequest(requestId, note),
    onSuccess: invalidate,
  });
}

export function useSavePlanMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PlanSaveInput) => savePlan(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.plans });
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.mine });
      void queryClient.invalidateQueries({ queryKey: subscriptionKeys.platformTenants });
      // The landing page reads the same prices through `public_plans()`.
      void queryClient.invalidateQueries({ queryKey: ['landing_plans'] });
    },
  });
}
