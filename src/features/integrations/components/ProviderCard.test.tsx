import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../../components/ui/Toast';
import { arIntegrations } from '../strings';
import { emptyState } from '../state';
import { integrationDef } from '../catalog';
import { ProviderCard } from './ProviderCard';

vi.mock('../../../lib/supabase', () => ({
  supabaseUrl: 'https://project.supabase.co',
  supabasePublishableKey: 'sb_publishable_test',
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}));

function renderCard(canManage: boolean) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ProviderCard
          def={integrationDef('paymob')}
          state={{ ...emptyState('paymob'), secretHints: { api_key: '…c3d4' } }}
          canManage={canManage}
        />
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('ProviderCard', () => {
  it('shows the provider, its state and the masked hint instead of the key', () => {
    renderCard(true);
    expect(screen.getByRole('heading', { name: 'Paymob' })).toBeDefined();
    expect(screen.getByText(arIntegrations.statuses.not_connected)).toBeDefined();
    expect(screen.getByText(/…c3d4/)).toBeDefined();
  });

  it('offers no save button to a member who cannot manage the company', () => {
    renderCard(false);
    expect(screen.queryByRole('button', { name: arIntegrations.actions.save })).toBeNull();
    expect(screen.getByText(arIntegrations.readOnlyNotice)).toBeDefined();
  });

  it('shows the webhook address the provider should call', () => {
    renderCard(true);
    expect(screen.getByText(/webhook=paymob/)).toBeDefined();
  });
});
