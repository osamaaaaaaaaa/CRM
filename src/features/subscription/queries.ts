import { useQuery } from '@tanstack/react-query';
import { fetchIsPlatformAdmin, fetchMySubscription, fetchPlans, fetchPlatformTenants } from './api';

export const subscriptionKeys = {
  mine: ['my_subscription'] as const,
  plans: ['plans'] as const,
  platformAdmin: ['platform_admin'] as const,
  platformTenants: ['platform_tenants'] as const,
};

/**
 * The tenant's subscription, shared through the cache by the shell, the module gate and the
 * subscription screen so the banner, the nav and the plan page cannot disagree.
 */
export function useMySubscriptionQuery() {
  return useQuery({
    queryKey: subscriptionKeys.mine,
    queryFn: fetchMySubscription,
  });
}

export function usePlansQuery() {
  return useQuery({
    queryKey: subscriptionKeys.plans,
    queryFn: fetchPlans,
  });
}

/**
 * Whether this account may see every tenant. The answer is the database's, through a
 * security definer function; the screen only mirrors it to decide what to render.
 */
export function usePlatformAdminQuery() {
  return useQuery({
    queryKey: subscriptionKeys.platformAdmin,
    queryFn: fetchIsPlatformAdmin,
    staleTime: 5 * 60 * 1000,
    // The owner console waits on this answer before it renders anything, so a failure has to
    // surface as a failure at once. Four attempts with backoff behind a loading screen is a
    // twenty-second blank page for someone who simply is not an admin.
    retry: false,
  });
}

export function usePlatformTenantsQuery(enabled: boolean) {
  return useQuery({
    queryKey: subscriptionKeys.platformTenants,
    queryFn: fetchPlatformTenants,
    enabled,
  });
}
