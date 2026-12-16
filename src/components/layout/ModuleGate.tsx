import type { ReactNode } from 'react';
import { useTenantModules } from '../../features/modules/api';
import type { ModuleKey } from '../../features/modules/types';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { ErrorState, LoadingState, ModuleDisabledState, NoPermissionState } from '../ui/StateView';

/**
 * The route half of "a disabled module has no screen". While the module is off the page it
 * wraps is never rendered, so none of its queries fire, and the reader gets a screen that
 * says which module is off and where to turn it on.
 */
export function ModuleGate({ module, children }: { module: ModuleKey; children: ReactNode }) {
  const { isEnabled, isLoading, error, refetch } = useTenantModules();

  if (isLoading) return <LoadingState />;
  if (error) {
    if (isPermissionError(error)) return <NoPermissionState />;
    return <ErrorState message={mapErrorToArabic(error)} onRetry={() => void refetch()} />;
  }
  if (!isEnabled(module)) return <ModuleDisabledState module={module} />;
  return <>{children}</>;
}
