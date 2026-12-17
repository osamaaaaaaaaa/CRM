import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatMoneyEGP } from '../../lib/format';
import { LANDING_PLANS } from '../../features/landing/plans';
import { LandingPage } from './LandingPage';

/**
 * The page asks `public_plans()` for the live prices. These tests run with that read failing,
 * which is the state of a project that has not had the dashboard migration applied yet: the
 * page must still show the three plans and their prices from the mirror in `plans.ts`.
 */
vi.mock('../../lib/supabase', () => ({
  supabaseUrl: 'https://project.supabase.co',
  supabasePublishableKey: 'sb_publishable_test',
  supabase: {
    rpc: vi.fn(async () => ({ data: null, error: { message: 'not_available', code: '42883' } })),
  },
}));

/**
 * Currency text from `Intl` carries a right-to-left mark and a non-breaking space, and the
 * query normalizer treats those differently from the matcher. Comparing on the digits and the
 * currency symbol alone keeps the assertion about the price, not about invisible characters.
 */
function priceMatcher(minor: number) {
  const expected = formatMoneyEGP(minor).replace(/[\u200e\u200f\u00a0\s]/g, '');
  // The amount and its currency suffix are two nodes inside the figure cell, so the
  // matcher reads the cell's whole textContent instead of one text node.
  return () =>
    [...document.querySelectorAll('.rw-price__amount')].find(
      (el) => (el.textContent ?? '').replace(/[\u200e\u200f\u00a0\s]/g, '') === expected
    ) ?? null;
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('LandingPage', () => {
  it('leads with the headline and one clear call to action', () => {
    renderPage();
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toContain(ar.landing.hero.titleFirst);
    expect(heading.textContent).toContain(ar.landing.hero.titleSecond);

    const signUpLinks = screen.getAllByRole('link', { name: ar.landing.hero.ctaPrimary });
    expect(signUpLinks.length).toBeGreaterThan(0);
    for (const link of signUpLinks) {
      expect(link.getAttribute('href')).toBe('/login?mode=signup');
    }
  });

  it('shows the three plans with their monthly prices when the live read fails', () => {
    renderPage();
    for (const plan of LANDING_PLANS) {
      expect(screen.getByRole('heading', { name: ar.plans.names[plan.code] })).toBeDefined();
      expect(priceMatcher(plan.priceMonthMinor)()).not.toBeNull();
    }
  });

  it('switches the cards to the yearly price, which is ten months', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: new RegExp(ar.landing.pricing.yearly) }));

    for (const plan of LANDING_PLANS) {
      expect(priceMatcher(plan.priceYearMinor)()).not.toBeNull();
    }
  });

  it('states the trial length without asking for a card', () => {
    renderPage();
    expect(screen.getByText(ar.landing.pricing.trialNote)).toBeDefined();
    expect(screen.getByText(ar.landing.hero.trustNoCard)).toBeDefined();
  });
});
