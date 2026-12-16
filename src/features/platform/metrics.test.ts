import { describe, expect, it } from 'vitest';
import {
  countByStatus,
  filterTenants,
  monthKey,
  monthlyRecurringMinor,
  planMix,
  signupSeries,
  upcomingEnds,
} from './metrics';
import type { Plan, PlatformTenant } from '../subscription/types';

function tenant(overrides: Partial<PlatformTenant>): PlatformTenant {
  return {
    tenant_id: 'tenant-1',
    name: 'شركة',
    slug: 'tenant-1',
    business_type: 'other',
    created_at: '2026-12-01T10:00:00.000Z',
    plan_code: 'growth',
    status: 'active',
    effective_status: 'active',
    billing_interval: 'month',
    trial_ends_at: null,
    current_period_end: '2027-01-15T10:00:00.000Z',
    used_users: 2,
    used_leads: 10,
    max_users: 8,
    max_leads: 10000,
    pending_request_id: null,
    pending_plan_code: null,
    pending_billing_interval: null,
    pending_requested_at: null,
    pending_note: null,
    ...overrides,
  };
}

function plan(code: string, monthMinor: number, yearMinor: number): Plan {
  return {
    code,
    price_month_minor: monthMinor,
    price_year_minor: yearMinor,
    max_users: null,
    max_leads: null,
    modules: [],
    trial_days: 14,
    sort_order: 0,
    is_active: true,
    created_at: '2026-12-16T00:00:00.000Z',
    updated_at: '2026-12-16T00:00:00.000Z',
  };
}

const PLANS = [
  plan('starter', 75000, 750000),
  plan('growth', 150000, 1500000),
  plan('pro', 290000, 2900000),
];

describe('platform metrics', () => {
  it('counts every tenant once, by the status the database derived', () => {
    const counts = countByStatus([
      tenant({ tenant_id: 'a', effective_status: 'active' }),
      tenant({ tenant_id: 'b', effective_status: 'trialing' }),
      tenant({ tenant_id: 'c', effective_status: 'expired' }),
      tenant({ tenant_id: 'd', effective_status: 'active' }),
    ]);
    expect(counts).toEqual({
      total: 4,
      active: 2,
      trialing: 1,
      past_due: 0,
      expired: 1,
      canceled: 0,
    });
  });

  it('spreads a yearly plan over twelve months and ignores trials and stopped plans', () => {
    const total = monthlyRecurringMinor(
      [
        tenant({ tenant_id: 'a', plan_code: 'growth', billing_interval: 'month' }),
        tenant({ tenant_id: 'b', plan_code: 'starter', billing_interval: 'year' }),
        tenant({ tenant_id: 'c', plan_code: 'pro', effective_status: 'trialing' }),
        tenant({ tenant_id: 'd', plan_code: 'pro', effective_status: 'canceled' }),
      ],
      PLANS
    );
    expect(total).toBe(150000 + 62500);
  });

  it('counts a tenant in the Cairo month it signed up in', () => {
    expect(monthKey('2026-11-30T22:30:00.000Z')).toBe('2026-12');
  });

  it('builds one bucket per month, oldest first, and drops signups outside the window', () => {
    const points = signupSeries(
      [
        tenant({ tenant_id: 'a', created_at: '2026-12-02T10:00:00.000Z' }),
        tenant({ tenant_id: 'b', created_at: '2026-12-20T10:00:00.000Z' }),
        tenant({ tenant_id: 'c', created_at: '2025-01-05T10:00:00.000Z' }),
      ],
      3,
      new Date('2026-12-16T10:00:00.000Z')
    );
    expect(points.map((point) => point.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(points.map((point) => point.value)).toEqual([0, 0, 2]);
  });

  it('lists the ends inside the window soonest first, and nothing already past', () => {
    const now = new Date('2026-12-16T10:00:00.000Z').getTime();
    const renewals = upcomingEnds(
      [
        tenant({ tenant_id: 'late', current_period_end: '2027-01-10T10:00:00.000Z' }),
        tenant({ tenant_id: 'soon', current_period_end: '2026-12-20T10:00:00.000Z' }),
        tenant({ tenant_id: 'past', current_period_end: '2026-12-01T10:00:00.000Z' }),
        tenant({
          tenant_id: 'trial',
          effective_status: 'trialing',
          trial_ends_at: '2026-12-18T10:00:00.000Z',
          current_period_end: '2027-06-01T10:00:00.000Z',
        }),
      ],
      30,
      now
    );
    expect(renewals.map((renewal) => renewal.tenant.tenant_id)).toEqual(['trial', 'soon', 'late']);
  });

  it('searches the name and the slug, and filters on the status', () => {
    const tenants = [
      tenant({ tenant_id: 'a', name: 'النور للتجارة', slug: 'alnoor' }),
      tenant({ tenant_id: 'b', name: 'روافد', slug: 'rawafed', effective_status: 'trialing' }),
    ];
    expect(filterTenants(tenants, 'نور', 'all').map((item) => item.tenant_id)).toEqual(['a']);
    expect(filterTenants(tenants, 'rawafed', 'all').map((item) => item.tenant_id)).toEqual(['b']);
    expect(filterTenants(tenants, '', 'trialing').map((item) => item.tenant_id)).toEqual(['b']);
    expect(filterTenants(tenants, 'nothing', 'all')).toEqual([]);
  });

  it('counts the tenants on each plan in the order the plans are sold', () => {
    const mix = planMix(
      [
        tenant({ tenant_id: 'a', plan_code: 'pro' }),
        tenant({ tenant_id: 'b', plan_code: 'starter' }),
        tenant({ tenant_id: 'c', plan_code: 'pro' }),
      ],
      PLANS
    );
    expect(mix).toEqual([
      { code: 'starter', count: 1 },
      { code: 'growth', count: 0 },
      { code: 'pro', count: 2 },
    ]);
  });
});
