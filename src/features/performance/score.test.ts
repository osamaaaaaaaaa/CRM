import { describe, expect, it } from 'vitest';
import {
  CONVERSION_SAMPLE_FLOOR,
  SCORE_WEIGHTS,
  metricValue,
  publishedWeights,
  rankByScore,
  scoreTeam,
  topMoverLabel,
} from './score';
import type { TeamMemberPerformance } from './types';

function member(
  overrides: Partial<TeamMemberPerformance> & { userId: string }
): TeamMemberPerformance {
  return {
    name: overrides.userId,
    role: 'sales',
    leadsOwned: 0,
    leadsTouched: 0,
    followupsDue: 0,
    followupsOverdue: 0,
    dealsOpen: 0,
    dealsWon: 0,
    dealsLost: 0,
    wonMinor: 0,
    targetMinor: 0,
    lastActivityAt: null,
    achievedPct: null,
    winRatePct: null,
    idleDays: null,
    isIdle: false,
    ...overrides,
  };
}

describe('the published weights', () => {
  it('add up to a hundred and are all named', () => {
    expect(SCORE_WEIGHTS.reduce((sum, weight) => sum + weight.weight, 0)).toBe(100);
    for (const weight of SCORE_WEIGHTS) {
      expect(weight.label.length).toBeGreaterThan(0);
      expect(weight.hint.length).toBeGreaterThan(0);
    }
  });

  it('give closing deals a quarter, so volume alone cannot lead the board', () => {
    // The volume player: the most closed deals, and ignores everything else he was given.
    const volume = member({
      userId: 'volume',
      dealsWon: 10,
      wonMinor: 1_000_000_00,
      leadsCreated: 40,
      leadsConverted: 2,
      followupsSettled: 20,
      followupsOnTime: 2,
      firstResponseMinutes: 600,
    });
    // The fair player: a third of the deals, and does the work around them.
    const careful = member({
      userId: 'careful',
      dealsWon: 3,
      wonMinor: 300_000_00,
      leadsCreated: 6,
      leadsConverted: 3,
      followupsSettled: 10,
      followupsOnTime: 8,
      firstResponseMinutes: 30,
    });

    const scores = scoreTeam([volume, careful]);
    const volumeScore = scores.get('volume')?.total ?? 0;
    const carefulScore = scores.get('careful')?.total ?? 0;

    expect(carefulScore).toBeGreaterThan(volumeScore);
    // And the volume player still gets the quarter he earned for closing.
    const dealsRow = scores.get('volume')?.breakdown.find((row) => row.key === 'dealsWon');
    expect(dealsRow?.points).toBe(25);
  });

  it('normalise each metric against the team best, so a big team is not a different scale', () => {
    const rows = [
      member({
        userId: 'a',
        dealsWon: 4,
        wonMinor: 400_000_00,
        leadsCreated: 10,
        leadsConverted: 4,
      }),
      member({
        userId: 'b',
        dealsWon: 2,
        wonMinor: 200_000_00,
        leadsCreated: 10,
        leadsConverted: 2,
      }),
    ];
    const scores = scoreTeam(rows);
    const a = scores.get('a');
    const b = scores.get('b');
    const aDeals = a?.breakdown.find((row) => row.key === 'dealsWon');
    const bDeals = b?.breakdown.find((row) => row.key === 'dealsWon');
    expect(aDeals?.share).toBe(1);
    expect(bDeals?.share).toBe(0.5);
  });

  it('drop a metric nobody can be measured on and rescale the rest to a hundred', () => {
    const rows = [
      member({
        userId: 'only',
        dealsWon: 2,
        wonMinor: 200_000_00,
        leadsCreated: 5,
        leadsConverted: 2,
        followupsSettled: 4,
        followupsOnTime: 4,
        // firstResponseMinutes left undefined: the path that answered cannot measure it
      }),
    ];
    const scores = scoreTeam(rows);
    const score = scores.get('only');
    expect(score?.total).toBe(100);
    const response = score?.breakdown.find((row) => row.key === 'response');
    expect(response?.available).toBe(false);
    expect(response?.points).toBe(0);
    expect(score?.weightsUsed.map((row) => row.key)).not.toContain('response');
  });

  it('say which metrics the current data cannot support', () => {
    const rows = [member({ userId: 'a', dealsWon: 1, wonMinor: 100_000_00 })];
    const weights = publishedWeights(rows);
    const byKey = new Map(weights.map((weight) => [weight.key, weight.available]));
    expect(byKey.get('dealsWon')).toBe(true);
    expect(byKey.get('dealValue')).toBe(true);
    expect(byKey.get('conversion')).toBe(false);
    expect(byKey.get('discipline')).toBe(false);
    expect(byKey.get('response')).toBe(false);
  });

  it('call deal value supported even in a month where nothing closed', () => {
    const rows = [member({ userId: 'a', dealsWon: 0, wonMinor: 0, leadsCreated: 4 })];
    const byKey = new Map(publishedWeights(rows).map((weight) => [weight.key, weight.available]));
    expect(byKey.get('dealsWon')).toBe(true);
    expect(byKey.get('dealValue')).toBe(true);
  });

  it('measure a small sample against the floor instead of its own size', () => {
    const tiny = member({ userId: 'tiny', leadsCreated: 2, leadsConverted: 1 });
    expect(metricValue(tiny, 'conversion')).toBeCloseTo(1 / CONVERSION_SAMPLE_FLOOR, 6);
    const enough = member({ userId: 'enough', leadsCreated: 10, leadsConverted: 5 });
    expect(metricValue(enough, 'conversion')).toBeCloseTo(0.5, 6);
  });

  it('never call a member with nothing to measure a zero-converter', () => {
    expect(metricValue(member({ userId: 'a' }), 'conversion')).toBeNull();
    expect(metricValue(member({ userId: 'a' }), 'discipline')).toBeNull();
    expect(metricValue(member({ userId: 'a' }), 'response')).toBeNull();
    expect(metricValue(member({ userId: 'a' }), 'dealValue')).toBeNull();
  });
});

describe('rankByScore', () => {
  it('orders by the score and numbers everyone, one to the end', () => {
    const rows = [
      member({ userId: 'low', dealsWon: 1, wonMinor: 100_000_00 }),
      member({ userId: 'high', dealsWon: 3, wonMinor: 300_000_00 }),
    ];
    const scores = scoreTeam(rows);
    const ranked = rankByScore(rows, scores);
    expect(ranked.map((row) => row.userId)).toEqual(['high', 'low']);
    expect(ranked.map((row) => row.rank)).toEqual([1, 2]);
  });

  it('names the metric that moved the score most', () => {
    const rows = [
      member({
        userId: 'a',
        dealsWon: 1,
        wonMinor: 100_000_00,
        leadsCreated: 5,
        leadsConverted: 5,
        followupsSettled: 2,
        followupsOnTime: 1,
        firstResponseMinutes: 60,
      }),
      member({ userId: 'b' }),
    ];
    const score = scoreTeam(rows).get('a');
    expect(topMoverLabel(score)).toBe(SCORE_WEIGHTS[0]?.label);
  });
});
