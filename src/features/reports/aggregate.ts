/**
 * Report maths, kept out of the screen so it can be tested on its own.
 *
 * Two bases are in play and the screen says so in its footnote:
 * - the pipeline and the trend count the rows created inside the range;
 * - the funnel and the conversion rate follow one cohort of leads (the leads
 *   created inside the range) and look at every deal linked to them, whenever
 *   that deal was opened.
 */
import { cairoDateKey } from '../reminders/schedule';
import type { PipelineStage } from '../deals/types';
import type { ReportDealRow, ReportLeadRow } from './types';
import { cairoDayStartIso, shiftKey, type RangeBounds } from './range';
import { numberLocale } from '../../lib/locale';

export type BucketSize = 'day' | 'week' | 'month';

export interface PipelineRow {
  stageId: string;
  name: string;
  color: string;
  isWon: boolean;
  isLost: boolean;
  probability: number;
  count: number;
  valueMinor: number;
  weightedMinor: number;
}

export interface SourceRow {
  /** Stored `source` value, `none` when the lead has no source. */
  key: string;
  leads: number;
  converted: number;
  won: number;
  sharePct: number;
  conversionPct: number | null;
}

export type FunnelKey = 'leads' | 'engaged' | 'deal' | 'won';

export interface FunnelStep {
  key: FunnelKey;
  count: number;
  /** Share of the step before it, `null` for the first step. */
  rateFromPrevPct: number | null;
}

export interface TrendPoint {
  /** First Cairo day of the bucket. */
  key: string;
  label: string;
  leads: number;
  deals: number;
  wonValueMinor: number;
}

export interface ReportSummary {
  leads: number;
  deals: number;
  openValueMinor: number;
  weightedMinor: number;
  wonCount: number;
  wonValueMinor: number;
  lostCount: number;
  conversionPct: number | null;
}

export interface ReportData {
  summary: ReportSummary;
  pipeline: PipelineRow[];
  sources: SourceRow[];
  funnel: FunnelStep[];
  trend: { bucket: BucketSize; points: TrendPoint[] };
  /** True when the range holds at least one lead or one deal. */
  hasData: boolean;
}

export interface BuildReportInput {
  leads: readonly ReportLeadRow[];
  deals: readonly ReportDealRow[];
  stages: readonly PipelineStage[];
  bounds: RangeBounds;
  bucketSize: BucketSize;
}

const dayLabelFormatter = new Intl.DateTimeFormat(numberLocale(), {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'numeric',
});

const monthLabelFormatter = new Intl.DateTimeFormat(numberLocale(), {
  timeZone: 'UTC',
  month: 'short',
  year: 'numeric',
});

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** A calendar day as a UTC noon Date, so formatting never shifts the day. */
function keyAsDate(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12, 0, 0));
}

export function bucketLabel(key: string, size: BucketSize): string {
  return (size === 'month' ? monthLabelFormatter : dayLabelFormatter).format(keyAsDate(key));
}

/** First Cairo day of every bucket that starts inside the range. */
export function buildBuckets(fromKey: string, toKey: string, size: BucketSize): string[] {
  const starts: string[] = [];
  if (size === 'month') {
    const [year, month] = fromKey.split('-').map(Number);
    let cursorYear = year ?? 1970;
    let cursorMonth = month ?? 1;
    let key = `${cursorYear}-${pad(cursorMonth)}-01`;
    while (key <= toKey) {
      starts.push(key);
      cursorMonth += 1;
      if (cursorMonth > 12) {
        cursorMonth = 1;
        cursorYear += 1;
      }
      key = `${cursorYear}-${pad(cursorMonth)}-01`;
    }
    return starts;
  }

  const step = size === 'week' ? 7 : 1;
  let key = fromKey;
  while (key <= toKey) {
    starts.push(key);
    key = shiftKey(key, step);
  }
  return starts;
}

/** Index of the bucket that holds `dayKey`, or -1 when it falls outside. */
function bucketIndexOf(dayKey: string, starts: readonly string[]): number {
  let found = -1;
  for (let index = 0; index < starts.length; index += 1) {
    const start = starts[index];
    if (start !== undefined && start <= dayKey) found = index;
    else break;
  }
  return found;
}

/**
 * One deal's weighted value: the amount times its stage's close probability, rounded once to
 * the piastre. The reports, the dashboard sparklines and the forecast all call this, so the
 * app has one weighting rule and three screens cannot disagree about a piastre.
 */
export function weightedAmountMinor(amountMinor: number, probability: number): number {
  return Math.round((amountMinor * probability) / 100);
}

function percent(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

function isInside(iso: string, fromMs: number, toMs: number): boolean {
  const time = Date.parse(iso);
  return Number.isFinite(time) && time >= fromMs && time < toMs;
}

export function buildReport(input: BuildReportInput): ReportData {
  const { leads, deals, stages, bounds, bucketSize } = input;
  const fromMs = Date.parse(bounds.fromIso);
  const toMs = Date.parse(bounds.toIso);

  const leadsInRange = leads.filter((lead) => isInside(lead.created_at, fromMs, toMs));
  const dealsInRange = deals.filter((deal) => isInside(deal.created_at, fromMs, toMs));

  const stageById = new Map(stages.map((stage) => [stage.id, stage]));
  const orderedStages = [...stages].sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)
  );

  const pipeline: PipelineRow[] = orderedStages.map((stage) => {
    const stageDeals = dealsInRange.filter((deal) => deal.stage_id === stage.id);
    const valueMinor = stageDeals.reduce((sum, deal) => sum + deal.amount_minor, 0);
    const weightedMinor = stageDeals.reduce(
      (sum, deal) => sum + weightedAmountMinor(deal.amount_minor, stage.probability),
      0
    );
    return {
      stageId: stage.id,
      name: stage.name,
      color: stage.color,
      isWon: stage.is_won,
      isLost: stage.is_lost,
      probability: stage.probability,
      count: stageDeals.length,
      valueMinor,
      weightedMinor,
    };
  });

  let openValueMinor = 0;
  let weightedMinor = 0;
  let wonCount = 0;
  let wonValueMinor = 0;
  let lostCount = 0;

  for (const deal of dealsInRange) {
    const stage = stageById.get(deal.stage_id);
    if (!stage) continue;
    if (stage.is_won) {
      wonCount += 1;
      wonValueMinor += deal.amount_minor;
    } else if (stage.is_lost) {
      lostCount += 1;
    } else {
      openValueMinor += deal.amount_minor;
      weightedMinor += weightedAmountMinor(deal.amount_minor, stage.probability);
    }
  }

  const leadIdsWithDeal = new Set<string>();
  const leadIdsWithWonDeal = new Set<string>();
  for (const deal of deals) {
    if (!deal.lead_id) continue;
    leadIdsWithDeal.add(deal.lead_id);
    if (stageById.get(deal.stage_id)?.is_won) leadIdsWithWonDeal.add(deal.lead_id);
  }

  // Each step is a superset of the one below it: a lead that already has a
  // deal counts as "moved", so the funnel can never widen on the way down.
  const engaged = leadsInRange.filter(
    (lead) =>
      lead.status !== 'new' || lead.converted_contact_id !== null || leadIdsWithDeal.has(lead.id)
  ).length;
  const withDeal = leadsInRange.filter((lead) => leadIdsWithDeal.has(lead.id)).length;
  const withWonDeal = leadsInRange.filter((lead) => leadIdsWithWonDeal.has(lead.id)).length;

  const funnelCounts: Array<{ key: FunnelKey; count: number }> = [
    { key: 'leads', count: leadsInRange.length },
    { key: 'engaged', count: engaged },
    { key: 'deal', count: withDeal },
    { key: 'won', count: withWonDeal },
  ];

  const funnel: FunnelStep[] = funnelCounts.map((step, index) => {
    const previous = index === 0 ? null : funnelCounts[index - 1];
    return {
      key: step.key,
      count: step.count,
      rateFromPrevPct: previous ? percent(step.count, previous.count) : null,
    };
  });

  const sourceTotals = new Map<string, { leads: number; converted: number; won: number }>();
  for (const lead of leadsInRange) {
    const key = lead.source && lead.source.trim() !== '' ? lead.source : 'none';
    const entry = sourceTotals.get(key) ?? { leads: 0, converted: 0, won: 0 };
    entry.leads += 1;
    if (lead.converted_contact_id !== null) entry.converted += 1;
    if (lead.status === 'won') entry.won += 1;
    sourceTotals.set(key, entry);
  }

  const sources: SourceRow[] = [...sourceTotals.entries()]
    .map(([key, totals]) => ({
      key,
      leads: totals.leads,
      converted: totals.converted,
      won: totals.won,
      sharePct: percent(totals.leads, leadsInRange.length) ?? 0,
      conversionPct: percent(totals.won, totals.leads),
    }))
    .sort((a, b) => b.leads - a.leads || a.key.localeCompare(b.key));

  const starts = buildBuckets(bounds.fromKey, bounds.toKey, bucketSize);
  const points: TrendPoint[] = starts.map((key) => ({
    key,
    label: bucketLabel(key, bucketSize),
    leads: 0,
    deals: 0,
    wonValueMinor: 0,
  }));

  const addToBucket = (iso: string, apply: (point: TrendPoint) => void): void => {
    const time = Date.parse(iso);
    if (!Number.isFinite(time) || time < fromMs || time >= toMs) return;
    const index = bucketIndexOf(cairoDateKey(new Date(time)), starts);
    const point = index >= 0 ? points[index] : undefined;
    if (point) apply(point);
  };

  for (const lead of leadsInRange) {
    addToBucket(lead.created_at, (point) => {
      point.leads += 1;
    });
  }
  for (const deal of dealsInRange) {
    addToBucket(deal.created_at, (point) => {
      point.deals += 1;
      if (stageById.get(deal.stage_id)?.is_won) point.wonValueMinor += deal.amount_minor;
    });
  }

  return {
    summary: {
      leads: leadsInRange.length,
      deals: dealsInRange.length,
      openValueMinor,
      weightedMinor,
      wonCount,
      wonValueMinor,
      lostCount,
      conversionPct: percent(withWonDeal, leadsInRange.length),
    },
    pipeline,
    sources,
    funnel,
    trend: { bucket: bucketSize, points },
    hasData: leadsInRange.length > 0 || dealsInRange.length > 0,
  };
}

export interface DashboardTrendInput {
  deals: readonly ReportDealRow[];
  stages: readonly PipelineStage[];
  activities: readonly { completed_at: string | null; created_at: string }[];
  now: Date;
  weeks?: number;
}

export interface DashboardTrend {
  /** Value of deals opened in each week, open stages only. */
  openValue: number[];
  weightedValue: number[];
  wonValue: number[];
  completedTasks: number[];
}

/**
 * The dashboard sparklines: four weekly buckets ending with the current week,
 * oldest first. They are flows ("what came in this week"), not a history of
 * the open-pipeline total, which this schema does not record.
 */
export function buildDashboardTrend(input: DashboardTrendInput): DashboardTrend {
  const weeks = input.weeks ?? 4;
  const today = cairoDateKey(input.now);
  const stageById = new Map(input.stages.map((stage) => [stage.id, stage]));

  const trend: DashboardTrend = {
    openValue: [],
    weightedValue: [],
    wonValue: [],
    completedTasks: [],
  };

  for (let offset = weeks - 1; offset >= 0; offset -= 1) {
    const toKey = shiftKey(today, -7 * offset);
    const fromKey = shiftKey(toKey, -6);
    const fromMs = Date.parse(cairoDayStartIso(fromKey));
    const toMs = Date.parse(cairoDayStartIso(shiftKey(toKey, 1)));

    let openValue = 0;
    let weightedValue = 0;
    let wonValue = 0;
    let completedTasks = 0;

    for (const deal of input.deals) {
      if (!isInside(deal.created_at, fromMs, toMs)) continue;
      const stage = stageById.get(deal.stage_id);
      if (!stage) continue;
      if (stage.is_won) {
        wonValue += deal.amount_minor;
      } else if (!stage.is_lost) {
        openValue += deal.amount_minor;
        weightedValue += weightedAmountMinor(deal.amount_minor, stage.probability);
      }
    }

    for (const activity of input.activities) {
      if (activity.completed_at && isInside(activity.completed_at, fromMs, toMs))
        completedTasks += 1;
    }

    trend.openValue.push(openValue);
    trend.weightedValue.push(weightedValue);
    trend.wonValue.push(wonValue);
    trend.completedTasks.push(completedTasks);
  }

  return trend;
}

/** The shape `report_snapshot(from, to)` returns, already summed by the database. */
export interface ReportSnapshotPayload {
  summary: {
    leads: number;
    deals: number;
    openValueMinor: number;
    weightedMinor: number;
    wonCount: number;
    wonValueMinor: number;
    lostCount: number;
    conversionPct: number | null;
  };
  pipeline: Array<{
    stageId: string;
    name: string;
    color: string;
    isWon: boolean;
    isLost: boolean;
    probability: number;
    count: number;
    valueMinor: number;
    weightedMinor: number;
  }>;
  sources: Array<{
    key: string;
    leads: number;
    converted: number;
    won: number;
    sharePct: number;
    conversionPct: number | null;
  }>;
  funnel: { leads: number; engaged: number; deal: number; won: number };
  hasData: boolean;
}

/** One Cairo day from `report_daily(from, to)`. */
export interface ReportDayRow {
  day: string;
  leadsCreated: number;
  dealsCreated: number;
  wonValueMinor: number;
}

/**
 * The same `ReportData` the screen already renders, assembled from the database's totals.
 *
 * The trend is the only part that still needs a little arithmetic here: the database says what
 * happened on each Cairo day, and the screen decides whether those days are drawn one by one
 * or folded into weeks or months. Bucketing a few hundred day rows is not the same as summing
 * a tenant's records, which is what used to happen and what this replaces.
 */
export function reportFromSnapshot(
  snapshot: ReportSnapshotPayload,
  days: readonly ReportDayRow[],
  bounds: RangeBounds,
  bucketSize: BucketSize
): ReportData {
  const funnelCounts: Array<{ key: FunnelKey; count: number }> = [
    { key: 'leads', count: snapshot.funnel.leads },
    { key: 'engaged', count: snapshot.funnel.engaged },
    { key: 'deal', count: snapshot.funnel.deal },
    { key: 'won', count: snapshot.funnel.won },
  ];

  const funnel: FunnelStep[] = funnelCounts.map((step, index) => {
    const previous = index === 0 ? null : funnelCounts[index - 1];
    return {
      key: step.key,
      count: step.count,
      rateFromPrevPct: previous ? percent(step.count, previous.count) : null,
    };
  });

  const starts = buildBuckets(bounds.fromKey, bounds.toKey, bucketSize);
  const points: TrendPoint[] = starts.map((key) => ({
    key,
    label: bucketLabel(key, bucketSize),
    leads: 0,
    deals: 0,
    wonValueMinor: 0,
  }));

  for (const day of days) {
    const index = bucketIndexOf(day.day, starts);
    const point = index >= 0 ? points[index] : undefined;
    if (!point) continue;
    point.leads += day.leadsCreated;
    point.deals += day.dealsCreated;
    point.wonValueMinor += day.wonValueMinor;
  }

  return {
    summary: {
      leads: snapshot.summary.leads,
      deals: snapshot.summary.deals,
      openValueMinor: snapshot.summary.openValueMinor,
      weightedMinor: snapshot.summary.weightedMinor,
      wonCount: snapshot.summary.wonCount,
      wonValueMinor: snapshot.summary.wonValueMinor,
      lostCount: snapshot.summary.lostCount,
      conversionPct: snapshot.summary.conversionPct,
    },
    pipeline: snapshot.pipeline.map((row) => ({
      stageId: row.stageId,
      name: row.name,
      color: row.color,
      isWon: row.isWon,
      isLost: row.isLost,
      probability: row.probability,
      count: row.count,
      valueMinor: row.valueMinor,
      weightedMinor: row.weightedMinor,
    })),
    sources: snapshot.sources.map((row) => ({
      key: row.key,
      leads: row.leads,
      converted: row.converted,
      won: row.won,
      sharePct: row.sharePct,
      conversionPct: row.conversionPct,
    })),
    funnel,
    trend: { bucket: bucketSize, points },
    hasData: snapshot.hasData,
  };
}
