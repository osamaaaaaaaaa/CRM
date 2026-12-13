import type { ReactNode } from 'react';
import { ar } from '../../i18n/ar';
import { Button } from './Button';

interface StateViewProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}

export function LoadingState() {
  return (
    <div className="flex min-h-[200px] items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/50 p-6">
      <p className="text-sm text-zinc-400">{ar.app.loading}</p>
    </div>
  );
}

export function EmptyState({ message, actionLabel, onAction }: StateViewProps) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-lg border border-zinc-800 bg-zinc-900/50 p-6 text-center">
      <p className="text-sm text-zinc-300">{message}</p>
      {actionLabel && onAction ? <Button onClick={onAction}>{actionLabel}</Button> : null}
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
    <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 rounded-lg border border-red-900/50 bg-zinc-900/50 p-6 text-center">
      <p className="text-sm text-red-400">{message}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          {ar.errors.retry}
        </Button>
      ) : null}
    </div>
  );
}

export function NoPermissionState() {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/50 p-6 text-center">
      <p className="text-sm font-medium text-zinc-200">{ar.errors.noPermissionPage}</p>
    </div>
  );
}
