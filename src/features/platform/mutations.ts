import { useMutation, useQueryClient } from '@tanstack/react-query';
import { settingsKeys } from '../settings/api';
import { subscriptionKeys } from '../subscription/queries';
import { extendSubscription, resumeSubscription } from './api';
import { platformKeys } from './queries';
import type { ExtendInput } from './types';

/** Extending or resuming changes the tenant row, the tenant's own view and the payment record. */
function usePlatformInvalidator() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: subscriptionKeys.platformTenants });
    void queryClient.invalidateQueries({ queryKey: subscriptionKeys.mine });
    void queryClient.invalidateQueries({ queryKey: platformKeys.billing });
    void queryClient.invalidateQueries({ queryKey: platformKeys.activity });
    void queryClient.invalidateQueries({ queryKey: settingsKeys.tenant });
  };
}

export function useExtendSubscriptionMutation() {
  const invalidate = usePlatformInvalidator();
  return useMutation({
    mutationFn: (input: ExtendInput) => extendSubscription(input),
    onSuccess: invalidate,
  });
}

export function useResumeSubscriptionMutation() {
  const invalidate = usePlatformInvalidator();
  return useMutation({
    mutationFn: ({ tenantId, note }: { tenantId: string; note: string }) =>
      resumeSubscription(tenantId, note),
    onSuccess: invalidate,
  });
}
