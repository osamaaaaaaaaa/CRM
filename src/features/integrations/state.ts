import type { IntegrationState, IntegrationStatus, ProviderId } from './types';

/** The state a provider has before anyone connects it. */
export function emptyState(provider: ProviderId): IntegrationState {
  return {
    provider,
    status: 'not_connected',
    config: {},
    secretHints: {},
    lastError: null,
    lastErrorAt: null,
    lastOkAt: null,
    connectedAt: null,
  };
}

/** One provider's state from the list the server returned, or the empty state. */
export function stateFor(
  states: readonly IntegrationState[],
  provider: ProviderId
): IntegrationState {
  return states.find((item) => item.provider === provider) ?? emptyState(provider);
}

/** Whether the feature behind a provider can run: the keys are saved and the last test passed. */
export function isReady(state: IntegrationState): boolean {
  return state.status === 'connected';
}

export function hasSavedSecrets(state: IntegrationState): boolean {
  return Object.keys(state.secretHints).length > 0;
}

/** A state the screen can show for a provider that has never been saved. */
export function statusLabelKey(status: IntegrationStatus): IntegrationStatus {
  return status;
}
