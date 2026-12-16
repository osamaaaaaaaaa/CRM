import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import type { ModuleKey } from '../../features/modules/types';
import { Button } from './Button';
import { PlusIcon, SettingsIcon } from './Icons';

interface StateViewProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}

export function LoadingState() {
  return (
    <div className="crm-card rounded-xl p-6 space-y-4">
      <div className="h-4 w-44 rounded-md animate-shimmer" />
      <div className="h-11 w-full rounded-lg animate-shimmer" />
      <div className="h-11 w-full rounded-lg animate-shimmer" />
      <div className="h-11 w-3/4 rounded-lg animate-shimmer" />
      <p className="pt-1 text-xs text-slate-400">{ar.app.loading}</p>
    </div>
  );
}

export function EmptyState({ message, actionLabel, onAction }: StateViewProps) {
  return (
    <div className="crm-card animate-card-rise flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-xl p-10 text-center">
      <div className="animate-float-gentle flex h-12 w-12 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 shadow-xs">
        <PlusIcon className="h-5 w-5" />
      </div>
      <p className="max-w-md text-sm leading-relaxed text-slate-600">{message}</p>
      {actionLabel && onAction ? (
        <Button onClick={onAction}>
          <PlusIcon />
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function ErrorState({
  message = ar.errors.genericLoad,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="crm-card animate-card-rise flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-xl border-rose-200 p-8 text-center">
      <p className="text-sm font-medium text-rose-600">{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {ar.errors.retry}
        </Button>
      ) : null}
    </div>
  );
}

export function NoPermissionState() {
  return (
    <div className="crm-card animate-card-rise flex min-h-[240px] flex-col items-center justify-center rounded-xl p-8 text-center">
      <p className="text-sm font-medium text-slate-700">{ar.errors.noPermissionPage}</p>
    </div>
  );
}

/**
 * The screen a route shows when its module is switched off for the tenant's business type.
 * It names the module and the way to turn it on, because a blank page or a silent redirect
 * reads as a bug.
 */
export function ModuleDisabledState({ module }: { module: ModuleKey }) {
  const navigate = useNavigate();
  return (
    <div className="crm-card animate-card-rise flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 shadow-xs">
        <SettingsIcon className="h-5 w-5" />
      </div>
      <p className="max-w-md text-sm font-semibold text-slate-800">
        {fillTemplate(ar.modules.disabledTitle, { module: ar.modules.names[module] })}
      </p>
      <p className="max-w-md text-xs leading-relaxed text-slate-500">{ar.modules.disabledBody}</p>
      <Button variant="secondary" size="sm" onClick={() => navigate('/settings')}>
        <SettingsIcon className="h-3.5 w-3.5" />
        {ar.modules.disabledAction}
      </Button>
    </div>
  );
}
