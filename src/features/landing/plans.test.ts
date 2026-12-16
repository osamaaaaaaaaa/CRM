import { describe, expect, it } from 'vitest';
import {
  LANDING_PLANS,
  LANDING_TRIAL_DAYS,
  toLandingPlans,
  toTrialDays,
  type PublicPlanRow,
} from './plans';
import { PLAN_CODES } from '../subscription/types';

function row(overrides: Partial<PublicPlanRow>): PublicPlanRow {
  return {
    code: 'starter',
    price_month_minor: 75000,
    price_year_minor: 750000,
    max_users: 2,
    max_leads: 1000,
    module_count: 7,
    trial_days: 14,
    sort_order: 1,
    ...overrides,
  };
}

/**
 * These numbers are the marketing page's promise. They mirror the seeded `public.plans`
 * rows, so a change to either side has to change both.
 */
describe('landing plan mirror', () => {
  it('lists every plan once, in the order the app sells them', () => {
    expect(LANDING_PLANS.map((plan) => plan.code)).toEqual([...PLAN_CODES]);
  });

  it('prices a year at ten months', () => {
    for (const plan of LANDING_PLANS) {
      expect(plan.priceYearMinor).toBe(plan.priceMonthMinor * 10);
    }
  });

  it('matches the seeded prices, limits and module counts', () => {
    expect(LANDING_PLANS).toEqual([
      {
        code: 'starter',
        priceMonthMinor: 75000,
        priceYearMinor: 750000,
        maxUsers: 2,
        maxLeads: 1000,
        moduleCount: 7,
      },
      {
        code: 'growth',
        priceMonthMinor: 150000,
        priceYearMinor: 1500000,
        maxUsers: 8,
        maxLeads: 10000,
        moduleCount: 15,
      },
      {
        code: 'pro',
        priceMonthMinor: 290000,
        priceYearMinor: 2900000,
        maxUsers: null,
        maxLeads: null,
        moduleCount: 15,
      },
    ]);
  });

  it('gives every plan the same trial', () => {
    expect(LANDING_TRIAL_DAYS).toBe(14);
  });
});

describe('live plans', () => {
  it('renders the rows the database sends, in the order it sorts them', () => {
    const plans = toLandingPlans([
      row({
        code: 'pro',
        price_month_minor: 300000,
        price_year_minor: 3000000,
        max_users: null,
        max_leads: null,
        sort_order: 3,
      }),
      row({ code: 'starter', sort_order: 1 }),
      row({ code: 'growth', price_month_minor: 160000, price_year_minor: 1600000, sort_order: 2 }),
    ]);
    expect(plans.map((plan) => plan.code)).toEqual(['starter', 'growth', 'pro']);
    expect(plans.find((plan) => plan.code === 'growth')?.priceMonthMinor).toBe(160000);
    expect(plans.find((plan) => plan.code === 'pro')?.maxUsers).toBeNull();
  });

  it('falls back to the mirror when the read is empty or unreadable', () => {
    expect(toLandingPlans([])).toEqual([...LANDING_PLANS]);
    expect(toLandingPlans(null)).toEqual([...LANDING_PLANS]);
    expect(toLandingPlans([row({ code: 'enterprise' })])).toEqual([...LANDING_PLANS]);
  });

  it('reads the trial length the database sells', () => {
    expect(toTrialDays([row({ trial_days: 21 })])).toBe(21);
    expect(toTrialDays(null)).toBe(LANDING_TRIAL_DAYS);
  });
});
