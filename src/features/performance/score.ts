import { ar } from '../../i18n/ar';
import type { RankedMember, TeamMemberPerformance } from './types';

/**
 * «مين أشطر» — one published formula, five metrics, weights that add up to 100.
 *
 * The trap this is built to avoid: whoever is handed the most leads always looks best on
 * volume. Closing deals is therefore only a quarter of the score, and the other three quarters
 * are about what the member does with what they were given: conversion, response, follow-up
 * discipline. A member who closes a lot but ignores their leads cannot lead the board.
 *
 * Every metric is normalised against the best member on that metric, so the score reads as
 * "share of the best on each axis", never as an absolute that a big team would dwarf a small
 * one with. Weights are shown on the screen and repeated in the member's own breakdown.
 */

export type ScoreKey =
  | 'dealsWon'
  | 'conversion'
  | 'discipline'
  | 'response'
  | 'dealValue';

export interface WeightRow {
  key: ScoreKey;
  weight: number;
  label: string;
  hint: string;
  /** True when the current data can compute this metric at all. */
  available: boolean;
}

export interface ScoreBreakdownRow extends WeightRow {
  /** The raw figure the member is measured on, or null when there is nothing to measure. */
  value: number | null;
  /** 0..1, share of the best member on this metric. */
  share: number;
  /** `weight * share`, the points this metric added. */
  points: number;
}

export interface Score {
  total: number;
  breakdown: ScoreBreakdownRow[];
}

/**
 * A conversion rate needs a denominator worth trusting: one lead that turned into one deal is
 * not a 100% converter. Small samples are measured against this floor instead of their own
 * size, so a member with two leads and one deal scores 1/5, not 1/2.
 */
export const CONVERSION_SAMPLE_FLOOR = 5;

/** The weights, in the order the screen prints them. They must sum to 100. */
export const SCORE_WEIGHTS: ReadonlyArray<{
  key: ScoreKey;
  weight: number;
  label: string;
  hint: string;
}> = [
  {
    key: 'dealsWon',
    weight: 25,
    label: ar.performance.weights.dealsWon,
    hint: ar.performance.weights.dealsWonHint,
  },
  {
    key: 'conversion',
    weight: 25,
    label: ar.performance.weights.conversion,
    hint: ar.performance.weights.conversionHint,
  },
  {
    key: 'discipline',
    weight: 25,
    label: ar.performance.weights.discipline,
    hint: ar.performance.weights.disciplineHint,
  },
  {
    key: 'response',
    weight: 15,
    label: ar.performance.weights.response,
    hint: ar.performance.weights.responseHint,
  },
  {
    key: 'dealValue',
    weight: 10,
    label: ar.performance.weights.dealValue,
    hint: ar.performance.weights.dealValueHint,
  },
];

/** The raw value for one metric, or null when the member has nothing to measure. */
export function metricValue(row: TeamMemberPerformance, key: ScoreKey): number | null {
  switch (key) {
    case 'dealsWon':
      return row.dealsWon;
    case 'conversion': {
      const leads = row.leadsCreated ?? 0;
      const converted = row.leadsConverted ?? 0;
      if (leads <= 0) return null;
      return converted / Math.max(leads, CONVERSION_SAMPLE_FLOOR);
    }
    case 'discipline': {
      const settled = row.followupsSettled ?? 0;
      if (settled <= 0) return null;
      return (row.followupsOnTime ?? 0) / settled;
    }
    case 'response':
      return row.firstResponseMinutes ?? null;
    case 'dealValue':
      return row.dealsWon > 0 ? row.wonMinor / row.dealsWon : null;
  }
}

function better(a: number, b: number, key: ScoreKey): number {
  // Response speed is the one metric where less is more.
  return key === 'response' ? (a < b ? a : b) : a > b ? a : b;
}

/**
 * One score per member.
 *
 * A metric nobody can be measured on (no leads created, no follow-up settled, no response
 * time recorded) drops out for the whole team rather than scoring everyone zero, and the
 * remaining weights are rescaled so the total stays out of 100.
 */
export function scoreTeam(
  rows: ReadonlyArray<TeamMemberPerformance>
): Map<string, Score & { weightsUsed: WeightRow[] }> {
  const values = new Map<string, Map<ScoreKey, number | null>>();
  for (const row of rows) {
    const per = new Map<ScoreKey, number | null>();
    for (const weight of SCORE_WEIGHTS) per.set(weight.key, metricValue(row, weight.key));
    values.set(row.userId, per);
  }

  const best = new Map<ScoreKey, number>();
  for (const weight of SCORE_WEIGHTS) {
    let top: number | null = null;
    for (const per of values.values()) {
      const value = per.get(weight.key) ?? null;
      if (value === null) continue;
      top = top === null ? value : better(top, value, weight.key);
    }
    if (top !== null && top > 0) best.set(weight.key, top);
  }

  const used = SCORE_WEIGHTS.filter((weight) => best.has(weight.key));
  const weightSum = used.reduce((sum, weight) => sum + weight.weight, 0);

  const result = new Map<string, Score & { weightsUsed: WeightRow[] }>();
  for (const row of rows) {
    const per = values.get(row.userId) ?? new Map<ScoreKey, number | null>();
    let total = 0;
    const breakdown: ScoreBreakdownRow[] = SCORE_WEIGHTS.map((weight) => {
      const value = per.get(weight.key) ?? null;
      const top = best.get(weight.key);
      const share =
        value === null || top === undefined || top === 0
          ? 0
          : weight.key === 'response'
            ? top / value
            : value / top;
      const points = (weight.weight / (weightSum || 100)) * share * 100;
      total += points;
      return { ...weight, available: top !== undefined, value, share, points };
    });
    result.set(row.userId, {
      total: Math.round(total * 10) / 10,
      breakdown,
      weightsUsed: used.map((weight) => ({ ...weight, available: true })),
    });
  }

  return result;
}

/** The metric that added the most points: the one-line answer to «رفعته إيه؟». */
export function topMoverLabel(score: Score | undefined): string | null {
  if (!score) return null;
  let best: { label: string; points: number } | null = null;
  for (const row of score.breakdown) {
    if (row.value === null || row.points <= 0) continue;
    if (!best || row.points > best.points) best = { label: row.label, points: row.points };
  }
  return best?.label ?? null;
}

/**
 * Everyone, best score first, with the rank the screens print.
 *
 * This is the order the roster uses, so a member's rank on the team page and on their own page
 * is the same number, and it is the number the published weights produce.
 */
export function rankByScore(
  rows: ReadonlyArray<TeamMemberPerformance>,
  scores: ReadonlyMap<string, Score>
): RankedMember[] {
  const sorted = [...rows].sort((a, b) => {
    const aScore = scores.get(a.userId)?.total ?? 0;
    const bScore = scores.get(b.userId)?.total ?? 0;
    if (aScore !== bScore) return bScore - aScore;
    if (a.dealsWon !== b.dealsWon) return b.dealsWon - a.dealsWon;
    if (a.wonMinor !== b.wonMinor) return b.wonMinor - a.wonMinor;
    return a.name.localeCompare(b.name, 'ar');
  });
  return sorted.map((row, index) => ({ ...row, rank: index + 1 }));
}

/**
 * Whether the path that answered can measure this metric at all.
 *
 * This is about the data, not about the month: a team that closed nothing this week can still
 * be measured on deal value, and saying «البيانات مش بتدعمه» about it would be a false claim
 * about the data. A metric is unsupported only when the fields it needs never arrived.
 */
export function metricSupported(
  rows: ReadonlyArray<TeamMemberPerformance>,
  key: ScoreKey
): boolean {
  switch (key) {
    case 'dealsWon':
    case 'dealValue':
      return true;
    case 'conversion':
      return rows.some((row) => row.leadsCreated !== undefined);
    case 'discipline':
      return rows.some((row) => row.followupsSettled !== undefined);
    case 'response':
      return rows.some((row) => row.firstResponseMinutes !== undefined);
  }
}

/** The weight rows as the screen prints them, with what the data can actually support. */
export function publishedWeights(rows: ReadonlyArray<TeamMemberPerformance>): WeightRow[] {
  return SCORE_WEIGHTS.map((weight) => ({
    ...weight,
    available: metricSupported(rows, weight.key),
  }));
}
