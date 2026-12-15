/**
 * The month's forecast, kept out of the screen so it can be tested on its own.
 *
 * Two dates do the work, and the screen says so in one line:
 * - what has been won is measured on the deal's `created_at`, because this schema has no
 *   closed-at column and that is the basis /reports already uses. Same deals, same number.
 * - the forward part is the open pipeline whose `expected_close_date` falls inside the month,
 *   each deal weighted by its stage's probability with the same rounding the reports use
 *   (`weightedAmountMinor`), so there is one money rule in the app, not two.
 *
 * A deal with no expected close date is never guessed into the month: it is counted in its own
 * bucket, with its weighted value, so the forecast cannot quietly inflate itself.
 */
import type { PipelineStage } from '../deals/types';
import { weightedAmountMinor } from '../reports/aggregate';
import type { RangeBounds } from '../reports/range';
import { monthKeyOfDate } from './month';
import type { ForecastDeal, SalesTarget } from './types';

export interface MoneyBucket {
  count: number;
  valueMinor: number;
}

export interface WeightedBucket extends MoneyBucket {
  weightedMinor: number;
}

export interface StageForecast {
  stageId: string;
  name: string;
  color: string;
  position: number;
  probability: number;
  count: number;
  valueMinor: number;
  weightedMinor: number;
}

export interface OwnerForecast {
  /** `null` is the bucket for deals nobody owns. */
  userId: string | null;
  name: string;
  role: string | null;
  targetMinor: number | null;
  wonMinor: number;
  wonCount: number;
  weightedMinor: number;
  openCount: number;
  /** Won plus the weighted pipeline expected to close this month. */
  forecastMinor: number;
  attainmentPct: number | null;
  gapMinor: number | null;
}

export interface ForecastMember {
  userId: string;
  name: string;
  role: string;
}

export interface ForecastInput {
  deals: readonly ForecastDeal[];
  stages: readonly PipelineStage[];
  targets: readonly SalesTarget[];
  members: readonly ForecastMember[];
  bounds: RangeBounds;
  monthKey: string;
}

export interface ForecastResult {
  /** Deals in a won stage opened inside the month. The same number /reports shows. */
  won: MoneyBucket;
  lost: MoneyBucket;
  /** Open deals expected to close inside the month. */
  open: WeightedBucket;
  /** Open deals with no expected close date: shown, never counted in the forecast. */
  openNoCloseDate: WeightedBucket;
  /** Open deals whose close date falls outside the month. */
  openOtherMonth: WeightedBucket;
  /** Deals opened before this month that already sit in a won stage, and are not in `won`. */
  wonEarlier: MoneyBucket;
  byStage: StageForecast[];
  byOwner: OwnerForecast[];
  forecastMinor: number;
  targetMinor: number;
  /** Positive means the forecast is short of the target. */
  gapMinor: number;
  attainmentPct: number | null;
  hasDeals: boolean;
  hasTargets: boolean;
  tenantDealCount: number;
}

function percent(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

function emptyBucket(): MoneyBucket {
  return { count: 0, valueMinor: 0 };
}

function emptyWeighted(): WeightedBucket {
  return { count: 0, valueMinor: 0, weightedMinor: 0 };
}

interface OwnerTotals {
  wonMinor: number;
  wonCount: number;
  weightedMinor: number;
  openCount: number;
}

function emptyOwnerTotals(): OwnerTotals {
  return { wonMinor: 0, wonCount: 0, weightedMinor: 0, openCount: 0 };
}

export function buildForecast(input: ForecastInput): ForecastResult {
  const fromMs = Date.parse(input.bounds.fromIso);
  const toMs = Date.parse(input.bounds.toIso);
  const stageById = new Map(input.stages.map((stage) => [stage.id, stage]));

  const won = emptyBucket();
  const lost = emptyBucket();
  const open = emptyWeighted();
  const openNoCloseDate = emptyWeighted();
  const openOtherMonth = emptyWeighted();
  const wonEarlier = emptyBucket();

  const stageTotals = new Map<string, StageForecast>();
  const ownerTotals = new Map<string, OwnerTotals>();

  const ownerFor = (key: string): OwnerTotals => {
    const existing = ownerTotals.get(key);
    if (existing) return existing;
    const created = emptyOwnerTotals();
    ownerTotals.set(key, created);
    return created;
  };

  for (const deal of input.deals) {
    const stage = stageById.get(deal.stage_id);
    if (!stage) continue;

    const createdMs = Date.parse(deal.created_at);
    const insideMonth = Number.isFinite(createdMs) && createdMs >= fromMs && createdMs < toMs;
    const owner = ownerFor(deal.owner_id ?? '');

    if (stage.is_won) {
      if (insideMonth) {
        won.count += 1;
        won.valueMinor += deal.amount_minor;
        owner.wonCount += 1;
        owner.wonMinor += deal.amount_minor;
      } else if (Number.isFinite(createdMs) && createdMs < fromMs) {
        wonEarlier.count += 1;
        wonEarlier.valueMinor += deal.amount_minor;
      }
      continue;
    }

    if (stage.is_lost) {
      if (insideMonth) {
        lost.count += 1;
        lost.valueMinor += deal.amount_minor;
      }
      continue;
    }

    const weighted = weightedAmountMinor(deal.amount_minor, stage.probability);
    const closeMonth = deal.expected_close_date ? monthKeyOfDate(deal.expected_close_date) : null;

    if (closeMonth === null) {
      openNoCloseDate.count += 1;
      openNoCloseDate.valueMinor += deal.amount_minor;
      openNoCloseDate.weightedMinor += weighted;
      continue;
    }

    if (closeMonth !== input.monthKey) {
      openOtherMonth.count += 1;
      openOtherMonth.valueMinor += deal.amount_minor;
      openOtherMonth.weightedMinor += weighted;
      continue;
    }

    open.count += 1;
    open.valueMinor += deal.amount_minor;
    open.weightedMinor += weighted;
    owner.openCount += 1;
    owner.weightedMinor += weighted;

    const stageRow: StageForecast = stageTotals.get(stage.id) ?? {
      stageId: stage.id,
      name: stage.name,
      color: stage.color,
      position: stage.position,
      probability: stage.probability,
      count: 0,
      valueMinor: 0,
      weightedMinor: 0,
    };
    stageRow.count += 1;
    stageRow.valueMinor += deal.amount_minor;
    stageRow.weightedMinor += weighted;
    stageTotals.set(stage.id, stageRow);
  }

  const targetByUser = new Map<string, number>();
  let targetMinor = 0;
  for (const target of input.targets) {
    targetMinor += target.target_minor;
    targetByUser.set(target.user_id, (targetByUser.get(target.user_id) ?? 0) + target.target_minor);
  }

  const rows: OwnerForecast[] = [];
  const seen = new Set<string>();
  for (const member of input.members) {
    seen.add(member.userId);
    const totals = ownerTotals.get(member.userId) ?? emptyOwnerTotals();
    rows.push(ownerRow(member.userId, member.name, member.role, totals, targetByUser));
  }
  for (const [key, totals] of ownerTotals) {
    if (seen.has(key)) continue;
    rows.push(ownerRow(key === '' ? null : key, '', null, totals, targetByUser));
  }
  for (const [userId] of targetByUser) {
    if (seen.has(userId)) continue;
    rows.push(ownerRow(userId, '', null, emptyOwnerTotals(), targetByUser));
  }

  rows.sort((a, b) => {
    const aPct = a.attainmentPct ?? -1;
    const bPct = b.attainmentPct ?? -1;
    if (aPct !== bPct) return bPct - aPct;
    if (a.forecastMinor !== b.forecastMinor) return b.forecastMinor - a.forecastMinor;
    return a.name.localeCompare(b.name);
  });

  const byStage = [...stageTotals.values()].sort(
    (a, b) => a.position - b.position || a.name.localeCompare(b.name)
  );

  const forecastMinor = won.valueMinor + open.weightedMinor;
  const hasDeals =
    won.count + lost.count + open.count + openNoCloseDate.count + openOtherMonth.count > 0;

  return {
    won,
    lost,
    open,
    openNoCloseDate,
    openOtherMonth,
    wonEarlier,
    byStage,
    byOwner: rows,
    forecastMinor,
    targetMinor,
    gapMinor: targetMinor - forecastMinor,
    attainmentPct: percent(forecastMinor, targetMinor),
    hasDeals,
    hasTargets: input.targets.length > 0,
    tenantDealCount: input.deals.length,
  };
}

function ownerRow(
  userId: string | null,
  name: string,
  role: string | null,
  totals: OwnerTotals,
  targetByUser: ReadonlyMap<string, number>
): OwnerForecast {
  const target = userId === null ? undefined : targetByUser.get(userId);
  const forecastMinor = totals.wonMinor + totals.weightedMinor;
  const targetMinor = target ?? null;
  return {
    userId,
    name,
    role,
    targetMinor,
    wonMinor: totals.wonMinor,
    wonCount: totals.wonCount,
    weightedMinor: totals.weightedMinor,
    openCount: totals.openCount,
    forecastMinor,
    attainmentPct: targetMinor === null ? null : percent(forecastMinor, targetMinor),
    gapMinor: targetMinor === null ? null : targetMinor - forecastMinor,
  };
}

export interface ForecastReconciliation {
  ok: boolean;
  forecastWonMinor: number;
  reportWonMinor: number;
  /** The team rows must add up to the tenant's won figure, or a deal was counted twice. */
  ownersWonMinor: number;
  ownersMatch: boolean;
}

/**
 * The two checks the screen runs on every render: the won figure is the one the reports screen
 * computes for the same month, and the per-person rows add up to it exactly once.
 */
export function reconcileForecast(
  result: ForecastResult,
  reportWonMinor: number
): ForecastReconciliation {
  const ownersWonMinor = result.byOwner.reduce((sum, row) => sum + row.wonMinor, 0);
  return {
    ok: result.won.valueMinor === reportWonMinor && ownersWonMinor === result.won.valueMinor,
    forecastWonMinor: result.won.valueMinor,
    reportWonMinor,
    ownersWonMinor,
    ownersMatch: ownersWonMinor === result.won.valueMinor,
  };
}
