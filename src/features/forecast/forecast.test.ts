import { describe, expect, it } from 'vitest';
import type { PipelineStage } from '../deals/types';
import { buildReport } from '../reports/aggregate';
import { buildForecast, reconcileForecast } from './forecast';
import { monthBounds } from './month';
import type { ForecastDeal, SalesTarget } from './types';

function stage(partial: Partial<PipelineStage> & { id: string }): PipelineStage {
  return {
    tenant_id: 'tenant',
    name: partial.id,
    position: 10,
    probability: 20,
    color: 'sky',
    is_won: false,
    is_lost: false,
    created_by: 'user',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...partial,
  };
}

const stages: PipelineStage[] = [
  stage({ id: 'discovery', position: 10, probability: 20 }),
  stage({ id: 'proposal', position: 30, probability: 65 }),
  stage({ id: 'won', position: 50, probability: 100, is_won: true }),
  stage({ id: 'lost', position: 60, probability: 0, is_lost: true }),
];

function deal(partial: Partial<ForecastDeal> & { id: string }): ForecastDeal {
  return {
    title: partial.id,
    stage_id: 'discovery',
    owner_id: 'u1',
    amount_minor: 0,
    created_at: '2026-12-05T10:00:00Z',
    expected_close_date: null,
    ...partial,
  };
}

const deals: ForecastDeal[] = [
  // won inside the month
  deal({ id: 'won-this-month', stage_id: 'won', amount_minor: 1_000_000 }),
  // won, but opened before the month: not part of this month's number
  deal({
    id: 'won-earlier',
    stage_id: 'won',
    amount_minor: 500_000,
    created_at: '2026-11-10T10:00:00Z',
  }),
  // open, expected this month, owned by u1
  deal({
    id: 'open-this-month',
    stage_id: 'proposal',
    amount_minor: 2_000_000,
    expected_close_date: '2026-12-20',
  }),
  // open, expected next month
  deal({
    id: 'open-next-month',
    stage_id: 'discovery',
    amount_minor: 1_000_000,
    owner_id: 'u2',
    expected_close_date: '2027-01-15',
  }),
  // open, no expected close date at all
  deal({ id: 'open-no-date', amount_minor: 400_000 }),
  // lost inside the month
  deal({ id: 'lost-this-month', stage_id: 'lost', amount_minor: 300_000 }),
  // open, expected this month, owned by nobody
  deal({
    id: 'open-unowned',
    stage_id: 'proposal',
    amount_minor: 900_000,
    owner_id: null,
    expected_close_date: '2026-12-02',
  }),
];

function target(userId: string, targetMinor: number): SalesTarget {
  return {
    id: `target-${userId}`,
    tenant_id: 'tenant',
    user_id: userId,
    period_start: '2026-12-01',
    target_minor: targetMinor,
    currency: 'EGP',
    note: null,
    created_by: 'user',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };
}

const targets = [target('u1', 3_000_000), target('u2', 1_000_000)];
const members = [
  { userId: 'u1', name: 'one@example.com', role: 'owner' },
  { userId: 'u2', name: 'two@example.com', role: 'sales' },
];

const bounds = monthBounds('2026-12');

function forecast() {
  return buildForecast({ deals, stages, targets, members, bounds, monthKey: '2026-12' });
}

describe('buildForecast', () => {
  it('counts only the deals won inside the month, and keeps the earlier ones separate', () => {
    const result = forecast();
    expect(result.won).toEqual({ count: 1, valueMinor: 1_000_000 });
    expect(result.wonEarlier).toEqual({ count: 1, valueMinor: 500_000 });
    expect(result.lost).toEqual({ count: 1, valueMinor: 300_000 });
  });

  it('weights the open pipeline by stage probability for the month only', () => {
    const result = forecast();
    expect(result.open).toEqual({ count: 2, valueMinor: 2_900_000, weightedMinor: 1_885_000 });
    expect(result.byStage).toHaveLength(1);
    expect(result.byStage[0]).toMatchObject({
      stageId: 'proposal',
      count: 2,
      valueMinor: 2_900_000,
      weightedMinor: 1_885_000,
    });
  });

  it('keeps deals with no close date and deals closing later out of the forecast', () => {
    const result = forecast();
    expect(result.openNoCloseDate).toEqual({
      count: 1,
      valueMinor: 400_000,
      weightedMinor: 80_000,
    });
    expect(result.openOtherMonth).toEqual({
      count: 1,
      valueMinor: 1_000_000,
      weightedMinor: 200_000,
    });
    expect(result.forecastMinor).toBe(1_000_000 + 1_885_000);
  });

  it('measures the month against the sum of the team targets', () => {
    const result = forecast();
    expect(result.targetMinor).toBe(4_000_000);
    expect(result.gapMinor).toBe(1_115_000);
    expect(result.attainmentPct).toBe(72);
    expect(result.hasTargets).toBe(true);
  });

  it('splits the month per owner and keeps unowned deals in their own row', () => {
    const result = forecast();
    const [first, second, third] = result.byOwner;
    expect(first).toMatchObject({
      userId: 'u1',
      wonMinor: 1_000_000,
      weightedMinor: 1_300_000,
      forecastMinor: 2_300_000,
      targetMinor: 3_000_000,
      gapMinor: 700_000,
      attainmentPct: 77,
    });
    expect(second).toMatchObject({ userId: 'u2', forecastMinor: 0, attainmentPct: 0 });
    expect(third).toMatchObject({ userId: null, forecastMinor: 585_000, targetMinor: null });
  });

  it('lists a member with no deals so a missing number is visible, not absent', () => {
    const result = buildForecast({
      deals: [],
      stages,
      targets: [],
      members,
      bounds,
      monthKey: '2026-12',
    });
    expect(result.byOwner).toHaveLength(2);
    expect(result.hasDeals).toBe(false);
    expect(result.hasTargets).toBe(false);
    expect(result.attainmentPct).toBeNull();
    expect(result.forecastMinor).toBe(0);
  });

  it('ignores a deal whose stage is gone', () => {
    const result = buildForecast({
      deals: [deal({ id: 'orphan', stage_id: 'missing', amount_minor: 5_000_000 })],
      stages,
      targets: [],
      members,
      bounds,
      monthKey: '2026-12',
    });
    expect(result.forecastMinor).toBe(0);
    expect(result.hasDeals).toBe(false);
  });
});

describe('reconcileForecast', () => {
  it('passes when the won figure is the one the reports compute for the same month', () => {
    const result = forecast();
    const report = buildReport({
      leads: [],
      deals: deals.map((row) => ({
        id: row.id,
        stage_id: row.stage_id,
        lead_id: null,
        amount_minor: row.amount_minor,
        created_at: row.created_at,
      })),
      stages,
      bounds,
      bucketSize: 'day',
    });
    expect(report.summary.wonValueMinor).toBe(result.won.valueMinor);
    const reconciliation = reconcileForecast(result, report.summary.wonValueMinor);
    expect(reconciliation.ok).toBe(true);
    expect(reconciliation.ownersWonMinor).toBe(result.won.valueMinor);
  });

  it('fails loudly when the two numbers drift apart', () => {
    const reconciliation = reconcileForecast(forecast(), 1_500_000);
    expect(reconciliation.ok).toBe(false);
    expect(reconciliation.forecastWonMinor).toBe(1_000_000);
    expect(reconciliation.reportWonMinor).toBe(1_500_000);
  });
});
