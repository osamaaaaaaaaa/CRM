import { arIntegrations } from '../strings';
import type { IntegrationStatus } from '../types';

const TONE: Record<IntegrationStatus, string> = {
  connected: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  error: 'border-rose-200 bg-rose-50 text-rose-700',
  not_connected: 'border-slate-200 bg-slate-100 text-slate-600',
};

const DOT: Record<IntegrationStatus, string> = {
  connected: 'bg-emerald-500',
  error: 'bg-rose-500',
  not_connected: 'bg-slate-400',
};

export function StatusPill({ status }: { status: IntegrationStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[status]}`} />
      {arIntegrations.statuses[status]}
    </span>
  );
}
