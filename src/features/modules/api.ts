import { useActiveTenantQuery } from '../settings/api';
import { useMySubscriptionQuery } from '../subscription/queries';
import { isModuleEnabled, sortModules, type ModuleKey } from './types';

/**
 * The modules the signed-in tenant has.
 *
 * One read of the tenant row, shared through the react-query cache by the shell, every gated
 * route and the dashboard, so the nav, the routes and the dashboard cannot disagree about
 * what is on. A screen that needs a module asks this hook and fires no query of its own while
 * the module is off.
 *
 * Two facts decide a module: what the business type enables (`tenants.enabled_modules`) and
 * what the plan sells (`plans.modules`). The second is packaging, not tenancy, so it is
 * applied here in the client; the database still owns every row through RLS. While either
 * read is in flight the list is treated as complete, so a slow plan query never flashes a
 * locked app.
 */
export function useTenantModules() {
  const tenantQuery = useActiveTenantQuery();
  const subscriptionQuery = useMySubscriptionQuery();
  const planModules = subscriptionQuery.data?.plan_modules ?? null;
  const modules = tenantQuery.data
    ? sortModules(tenantQuery.data.enabled_modules).filter(
        (module) => planModules === null || planModules.includes(module)
      )
    : null;

  return {
    tenant: tenantQuery.data ?? null,
    modules,
    isLoading: tenantQuery.isLoading,
    error: tenantQuery.error,
    refetch: tenantQuery.refetch,
    isEnabled: (module: ModuleKey) => isModuleEnabled(modules, module),
  };
}
