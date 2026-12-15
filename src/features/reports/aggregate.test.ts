import { describe, expect, it } from 'vitest';
import type { PipelineStage } from '../deals/types';
import type { ReportDealRow, ReportLeadRow } from './types';
import { buildBuckets, buildDashboardTrend, buildReport } from './aggregate';
import { bucketSizeForDays, resolveRange } from './range';

const NOW = new Date('2026-12-15T08:00:00Z'); // 10:00 Cairo

function stage(overrides: Partial<PipelineStage> & { id: string; name: string }): PipelineStage {
  return {
    tenant_id: 'tenant-a',
    position: 10,
    probability: 20,
    color: 'sky',
    is_won: false,
    is_lost: false,
    created_by: 'user-a',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const STAGES: PipelineStage[] = [
  stage({ id: 's1', name: 'تواصل أولي', position: 10, probability: 20 }),
  stage({ id: 's2', name: 'عرض سعر', position: 20, probability: 60 }),
  stage({ id: 's3', name: 'تم التعاقد', position: 30, probability: 100, is_won: true }),
  stage({ id: 's4', name: 'مفقود', position: 40, probability: 0, is_lost: true }),
];

function lead(overrides: Partial<ReportLeadRow> & { id: string }): ReportLeadRow {
  return {
    status: 'new',
    source: null,
    created_at: '2026-12-05T09:00:00.000Z',
    amount_minor: null,
    converted_contact_id: null,
    ...overrides,
  };
}

function deal(overrides: Partial<ReportDealRow> & { id: string }): ReportDealRow {
  return {
    stage_id: 's1',
    lead_id: null,
    amount_minor: 100_000,
    created_at: '2026-12-05T09:00:00.000Z',
    ...overrides,
  };
}

const bounds = resolveRange('last_30', NOW);
const bucketSize = bucketSizeForDays(bounds.days);

describe('buildReport', () => {
  it('groups the deals opened in the range by stage, with value and weighted value', () => {
    const report = buildReport({
      leads: [],
      deals: [
        deal({ id: 'd1', amount_minor: 1_000_000 }),
        deal({ id: 'd2', amount_minor: 500_000 }),
        deal({ id: 'd3', stage_id: 's2', amount_minor: 200_000 }),
      ],
      stages: STAGES,
      bounds,
      bucketSize,
    });

    const first = report.pipeline.find((row) => row.stageId === 's1');
    const second = report.pipeline.find((row) => row.stageId === 's2');

    expect(first?.count).toBe(2);
    expect(first?.valueMinor).toBe(1_500_000);
    expect(first?.weightedMinor).toBe(300_000);
    expect(second?.count).toBe(1);
    expect(second?.weightedMinor).toBe(120_000);
    expect(report.summary.openValueMinor).toBe(1_700_000);
    expect(report.summary.weightedMinor).toBe(420_000);
  });

  it('leaves records outside the range out of every number', () => {
    const report = buildReport({
      leads: [lead({ id: 'l1' }), lead({ id: 'l-old', created_at: '2026-01-05T09:00:00.000Z' })],
      deals: [
        deal({ id: 'd1' }),
        deal({ id: 'd-old', created_at: '2026-01-05T09:00:00.000Z' }),
        deal({ id: 'd-future', created_at: '2027-01-05T09:00:00.000Z' }),
      ],
      stages: STAGES,
      bounds,
      bucketSize,
    });

    expect(report.summary.leads).toBe(1);
    expect(report.summary.deals).toBe(1);
    expect(report.summary.openValueMinor).toBe(100_000);
  });

  it('counts won and lost deals separately from the open pipeline', () => {
    const report = buildReport({
      leads: [],
      deals: [
        deal({ id: 'd-won', stage_id: 's3', amount_minor: 700_000 }),
        deal({ id: 'd-lost', stage_id: 's4', amount_minor: 300_000 }),
        deal({ id: 'd-open', amount_minor: 200_000 }),
      ],
      stages: STAGES,
      bounds,
      bucketSize,
    });

    expect(report.summary.wonCount).toBe(1);
    expect(report.summary.wonValueMinor).toBe(700_000);
    expect(report.summary.lostCount).toBe(1);
    expect(report.summary.openValueMinor).toBe(200_000);
  });

  it('groups leads by source and keeps an unknown source and a missing one apart', () => {
    const report = buildReport({
      leads: [
        lead({ id: 'l1', source: 'facebook' }),
        lead({ id: 'l2', source: 'facebook', status: 'won', converted_contact_id: 'c1' }),
        lead({ id: 'l3', source: 'exhibition' }),
        lead({ id: 'l4', source: null }),
        lead({ id: 'l5', source: 'tiktok' }),
      ],
      deals: [],
      stages: STAGES,
      bounds,
      bucketSize,
    });

    const facebook = report.sources.find((row) => row.key === 'facebook');
    expect(facebook?.leads).toBe(2);
    expect(facebook?.converted).toBe(1);
    expect(facebook?.won).toBe(1);
    expect(facebook?.sharePct).toBe(40);
    expect(facebook?.conversionPct).toBe(50);

    expect(report.sources.find((row) => row.key === 'none')?.leads).toBe(1);
    expect(report.sources.find((row) => row.key === 'tiktok')?.leads).toBe(1);
  });

  it('follows one lead cohort down the funnel, even when the deal opened later', () => {
    const report = buildReport({
      leads: [
        lead({ id: 'l1', status: 'contacted' }),
        lead({ id: 'l2', status: 'qualified', converted_contact_id: 'c2' }),
        lead({ id: 'l3', status: 'won', converted_contact_id: 'c3' }),
        lead({ id: 'l4' }),
      ],
      deals: [
        // Opened after the range, but it belongs to a lead created inside it.
        deal({ id: 'd1', lead_id: 'l2', created_at: '2027-02-01T09:00:00.000Z' }),
        deal({ id: 'd2', lead_id: 'l3', stage_id: 's3', created_at: '2027-02-01T09:00:00.000Z' }),
      ],
      stages: STAGES,
      bounds,
      bucketSize,
    });

    const counts = report.funnel.map((step) => step.count);
    expect(counts).toEqual([4, 3, 2, 1]);
    // A funnel that widens on the way down would be a bug, not a report.
    expect(counts.every((count, index) => index === 0 || count <= (counts[index - 1] ?? 0))).toBe(
      true
    );
    expect(report.funnel[0]?.rateFromPrevPct).toBeNull();
    expect(report.funnel[1]?.rateFromPrevPct).toBe(75);
    expect(report.funnel[3]?.rateFromPrevPct).toBe(50);
    expect(report.summary.conversionPct).toBe(25);
  });

  it('buckets the range by Cairo day and counts late-evening records on their own day', () => {
    const report = buildReport({
      leads: [
        // 23:30 Cairo on the 15th is 21:30Z, still the 15th in Cairo.
        lead({ id: 'l1', created_at: '2026-12-15T21:30:00.000Z' }),
        // 00:30 Cairo on the 14th is 22:30Z on the 13th.
        lead({ id: 'l2', created_at: '2026-12-13T22:30:00.000Z' }),
      ],
      deals: [],
      stages: STAGES,
      bounds,
      bucketSize,
    });

    expect(report.trend.bucket).toBe('day');
    expect(report.trend.points).toHaveLength(30);
    const last = report.trend.points[report.trend.points.length - 1];
    const dayBefore = report.trend.points[report.trend.points.length - 2];
    expect(last?.leads).toBe(1);
    expect(dayBefore?.leads).toBe(1);
  });

  it('says there is no data instead of inventing zeros for an empty tenant', () => {
    const report = buildReport({
      leads: [],
      deals: [],
      stages: STAGES,
      bounds,
      bucketSize,
    });

    expect(report.hasData).toBe(false);
    expect(report.sources).toEqual([]);
    expect(report.summary.conversionPct).toBeNull();
    expect(report.funnel.map((step) => step.count)).toEqual([0, 0, 0, 0]);
    expect(report.funnel[1]?.rateFromPrevPct).toBeNull();
  });
});

describe('buildBuckets', () => {
  it('starts a weekly roll-up every seven days from the first day of the range', () => {
    expect(buildBuckets('2026-12-01', '2026-12-20', 'week')).toEqual([
      '2026-12-01',
      '2026-12-08',
      '2026-12-15',
    ]);
  });

  it('starts a monthly roll-up on the first of each month', () => {
    expect(buildBuckets('2026-11-15', '2027-01-10', 'month')).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ]);
  });
});

describe('buildDashboardTrend', () => {
  it('returns four weekly flows, oldest first', () => {
    const trend = buildDashboardTrend({
      deals: [
        deal({ id: 'd1', amount_minor: 400_000, created_at: '2026-12-14T09:00:00.000Z' }),
        deal({
          id: 'd2',
          stage_id: 's3',
          amount_minor: 900_000,
          created_at: '2026-12-01T09:00:00.000Z',
        }),
        deal({
          id: 'd3',
          stage_id: 's4',
          amount_minor: 500_000,
          created_at: '2026-12-01T09:00:00.000Z',
        }),
        deal({ id: 'd4', amount_minor: 100_000, created_at: '2026-08-01T09:00:00.000Z' }),
      ],
      stages: STAGES,
      activities: [
        { created_at: '2026-12-14T09:00:00.000Z', completed_at: '2026-12-14T10:00:00.000Z' },
        { created_at: '2026-12-13T09:00:00.000Z', completed_at: null },
        { created_at: '2026-11-01T09:00:00.000Z', completed_at: '2026-11-01T10:00:00.000Z' },
      ],
      now: NOW,
    });

    expect(trend.openValue).toHaveLength(4);
    expect(trend.openValue[3]).toBe(400_000);
    expect(trend.weightedValue[3]).toBe(80_000);
    expect(trend.wonValue[1]).toBe(900_000);
    expect(trend.wonValue[2]).toBe(0);
    expect(trend.openValue[0]).toBe(0);
    expect(trend.completedTasks[3]).toBe(1);
    expect(trend.completedTasks[0]).toBe(0);
  });
});
