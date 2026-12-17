import { formatCairoDateTime } from '../../../lib/format';
import { arIntegrations } from '../strings';
import type { IntegrationEvent, IntegrationEventKind } from '../types';

function kindLabel(kind: IntegrationEventKind): string {
  return arIntegrations.events.kinds[kind] ?? kind;
}

const TONE: Record<IntegrationEvent['status'], string> = {
  ok: 'bg-emerald-500',
  error: 'bg-rose-500',
  ignored: 'bg-slate-400',
};

export function EventLog({
  events,
  isLoading,
  isError,
}: {
  events: readonly IntegrationEvent[];
  isLoading: boolean;
  isError: boolean;
}) {
  return (
    <section className="crm-card rounded-xl p-4 sm:p-5">
      <h3 className="mb-3 text-sm font-bold text-slate-900">{arIntegrations.events.title}</h3>
      {isLoading ? (
        <div className="space-y-2">
          <div className="h-3 w-40 animate-shimmer rounded" />
          <div className="h-3 w-56 animate-shimmer rounded" />
        </div>
      ) : isError ? (
        <p className="text-xs text-rose-600">{arIntegrations.messages.unknown}</p>
      ) : events.length === 0 ? (
        <p className="text-xs text-slate-500">{arIntegrations.events.empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {events.map((event) => (
            <li key={event.id} className="flex flex-wrap items-start gap-2 py-2">
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${TONE[event.status]}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-800">
                  {kindLabel(event.kind)}
                  {event.message ? (
                    <span className="font-normal text-slate-600"> — {event.message}</span>
                  ) : null}
                </p>
                <p className="text-xs text-slate-400">{formatCairoDateTime(event.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
