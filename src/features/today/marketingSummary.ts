/**
 * The arithmetic behind the marketing desk's النهاردة.
 *
 * Kept apart from the reads (in `marketing.ts`) so it can be tested without a database: the
 * screen's whole claim — "this source brings leads and this one converts" — is a fold over
 * rows, and a fold is the part that is wrong quietly.
 */

export interface LeadFact {
  source: string | null;
  status: string;
  created_at: string;
}

export interface SourcePerformance {
  /** The stored source value, or null for a lead entered without one. */
  source: string | null;
  enteredToday: number;
  total: number;
  won: number;
  /** Whole percent, 0 when the source has no leads in the window. */
  conversionPercent: number;
}

export interface MarketingSummary {
  enteredToday: number;
  enteredInWindow: number;
  sources: SourcePerformance[];
  /** True when the window held more leads than one read returns: the numbers are a floor. */
  truncated: boolean;
  /** How many days the conversion column looks back, so the screen can say it without guessing. */
  windowDays: number;
}

const WON = 'won';

/**
 * Leads per source, entered today and converted over the window.
 *
 * A source with nothing entered today still appears while it has leads in the window: a channel
 * that stopped bringing leads this morning is the most useful row on the screen, and dropping it
 * would hide exactly the change someone is looking for.
 */
export function summariseEntries(
  rows: readonly LeadFact[],
  dayStart: Date,
  windowDays: number,
  truncated: boolean
): MarketingSummary {
  const dayStartMs = dayStart.getTime();
  const bySource = new Map<string | null, { enteredToday: number; total: number; won: number }>();
  let enteredToday = 0;

  for (const row of rows) {
    const key = row.source && row.source.trim() !== '' ? row.source : null;
    const bucket = bySource.get(key) ?? { enteredToday: 0, total: 0, won: 0 };
    bucket.total += 1;
    if (row.status === WON) bucket.won += 1;
    if (new Date(row.created_at).getTime() >= dayStartMs) {
      bucket.enteredToday += 1;
      enteredToday += 1;
    }
    bySource.set(key, bucket);
  }

  const sources: SourcePerformance[] = [...bySource.entries()]
    .map(([source, bucket]) => ({
      source,
      enteredToday: bucket.enteredToday,
      total: bucket.total,
      won: bucket.won,
      conversionPercent: bucket.total === 0 ? 0 : Math.round((bucket.won / bucket.total) * 100),
    }))
    // The busiest source first, then the one that converts, then the name, so the order never
    // depends on the order rows arrived in.
    .sort(
      (a, b) =>
        b.enteredToday - a.enteredToday ||
        b.conversionPercent - a.conversionPercent ||
        b.total - a.total ||
        (a.source ?? '').localeCompare(b.source ?? '')
    );

  return { enteredToday, enteredInWindow: rows.length, sources, truncated, windowDays };
}
