import { useActiveTenantQuery } from '../settings/api';
import { isModuleEnabled, sortModules, type ModuleKey } from './types';

/**
 * The modules the signed-in tenant has.
 *
 * One read of the tenant row, shared through the react-query cache by the shell, every gated
 * route and the dashboard, so the nav, the routes and the dashboard cannot disagree about
 * what is on. A screen that needs a module asks this hook and fires no query of its own while
 * the module is off.
 */
export function useTenantModules() {
  const tenantQuery = useActiveTenantQuery();
  const modules = tenantQuery.data ? sortModules(tenantQuery.data.enabled_modules) : null;

  return {
    tenant: tenantQuery.data ?? null,
    modules,
    isLoading: tenantQuery.isLoading,
    error: tenantQuery.error,
    refetch: tenantQuery.refetch,
    isEnabled: (module: ModuleKey) => isModuleEnabled(modules, module),
  };
}
