import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ar } from './i18n/ar';

vi.mock('./features/auth/useAuth', () => ({
  useAuth: () => ({
    session: null,
    tenantId: null,
    tenantRole: null,
    isLoading: false,
  }),
}));

vi.mock('./lib/supabase', () => ({
  supabaseUrl: 'https://project.supabase.co',
  supabasePublishableKey: 'sb_publishable_test',
  supabase: {
    auth: {
      getSession: vi.fn(),
      refreshSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}));

import { App } from './App';

describe('App routing', () => {
  it('redirects unauthenticated users to the Arabic sign-in screen', () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/leads']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(screen.getByRole('heading', { name: ar.auth.signInTitle })).toBeDefined();
  });

  it('serves the landing page at the public path to a visitor', () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toContain(ar.landing.hero.titleFirst);
  });
});
