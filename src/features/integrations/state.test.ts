import { describe, expect, it } from 'vitest';
import { emptyState, hasSavedSecrets, isReady, stateFor } from './state';
import type { IntegrationState } from './types';

const connected: IntegrationState = {
  ...emptyState('whatsapp'),
  status: 'connected',
  secretHints: { token: '…a1b2' },
};

describe('integration state', () => {
  it('falls back to the empty state when the server has no row', () => {
    const state = stateFor([connected], 'eta');
    expect(state.provider).toBe('eta');
    expect(state.status).toBe('not_connected');
  });

  it('finds the provider the server returned', () => {
    expect(stateFor([connected], 'whatsapp')).toBe(connected);
  });

  it('is ready only when the last test connected it', () => {
    expect(isReady(connected)).toBe(true);
    expect(isReady({ ...connected, status: 'error' })).toBe(false);
    expect(isReady({ ...connected, status: 'not_connected' })).toBe(false);
  });

  it('knows a key is saved from the hint alone', () => {
    expect(hasSavedSecrets(connected)).toBe(true);
    expect(hasSavedSecrets(emptyState('eta'))).toBe(false);
  });
});
