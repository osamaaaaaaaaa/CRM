import { useQuery } from '@tanstack/react-query';
import { fetchTenantActivity, fetchTenantBilling } from './api';

export const platformKeys = {
  activity: ['platform_tenant_activity'] as const,
  billing: ['platform_tenant_billing'] as const,
};

/**
 * Last activity per tenant. The function arrives with the dashboard migration, so a project
 * that has not applied it yet answers with an error; that is a missing column on the screen,
 * not a broken page, which is why the query does not retry and the caller reads `data` only.
 */
export function useTenantActivityQuery(enabled: boolean) {
  return useQuery({
    queryKey: platformKeys.activity,
    queryFn: fetchTenantActivity,
    enabled,
    retry: false,
    staleTime: 60 * 1000,
  });
}

/** The recorded payment on each subscription, for the tenant detail screen. */
export function useTenantBillingQuery(enabled: boolean) {
  return useQuery({
    queryKey: platformKeys.billing,
    queryFn: fetchTenantBilling,
    enabled,
    retry: false,
    staleTime: 60 * 1000,
  });
}
