import { INTEGRATIONS } from '../catalog';
import { useIntegrationEventsQuery } from '../queries';
import { stateFor } from '../state';
import type { IntegrationState } from '../types';
import { EventLog } from './EventLog';
import { ProviderCard } from './ProviderCard';

export function ConnectionsTab({
  states,
  canManage,
  canReadEvents,
}: {
  states: readonly IntegrationState[];
  canManage: boolean;
  canReadEvents: boolean;
}) {
  const events = useIntegrationEventsQuery(canReadEvents);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {INTEGRATIONS.map((def) => (
          <ProviderCard
            key={def.id}
            def={def}
            state={stateFor(states, def.id)}
            canManage={canManage}
          />
        ))}
      </div>
      {canReadEvents ? (
        <EventLog
          events={events.data ?? []}
          isLoading={events.isLoading}
          isError={events.isError}
        />
      ) : null}
    </div>
  );
}
