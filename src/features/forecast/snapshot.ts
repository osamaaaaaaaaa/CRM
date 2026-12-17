/**
 * The month's forecast as the database computes it.
 *
 * `forecast_snapshot` returns the same buckets the screen draws, already summed, so the screen
 * no longer loads every deal in the tenant to add them up in the browser. This module only
 * shapes that answer into the `ForecastResult` the screen already renders, and does the one
 * piece of arithmetic that is not a sum over rows: the target comparison, from two figures the
 * database produced.
 */
import { callRpc } from '../../lib/rpc';
import type { PipelineStage } from '../deals/types';
import type { ForecastMember, ForecastResult, OwnerForecast, StageForecast } from './forecast';

export interface ForecastSnapshotPayload {
  owners: Array<{
    userId: string | null;
    wonCount: number;
    wonMinor: number;
    openCount: number;
    targetMinor: number | null;
    weightedMinor: number;
    openValueMinor: number;
  }>;
  stages: Array<{
    stageId: string;
    openCount: number;
    weightedMinor: number;
    openValueMinor: number;
  }>;
  wonCount: number;
  wonMinor: number;
  lostCount: number;
  lostMinor: number;
  openCount: number;
  targetMinor: number;
  weightedMinor: number;
  openValueMinor: number;
  openNoDateCount: number;
  tenantDealCount: number;
  wonEarlierCount: number;
  wonEarlierMinor: number;
  openOtherMonthCount: number;
  openNoDateValueMinor: number;
  openNoDateWeightedMinor: number;
  openOtherMonthValueMinor: number;
  openOtherMonthWeightedMinor: number;
}

/** The month, summed by `forecast_snapshot`. `p_month_start` and `p_month_end` are dates. */
export async function forecastSnapshot(
  fromKey: string,
  toKey: string
): Promise<ForecastSnapshotPayload> {
  return callRpc<ForecastSnapshotPayload>('forecast_snapshot', {
    p_month_start: fromKey,
    p_month_end: toKey,
  });
}

function percentOf(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

export function toForecastResult(
  raw: ForecastSnapshotPayload,
  stages: readonly PipelineStage[],
  members: readonly ForecastMember[]
): ForecastResult {
  const stageById = new Map(stages.map((stage) => [stage.id, stage]));
  const memberById = new Map(members.map((member) => [member.userId, member]));

  const byStage: StageForecast[] = raw.stages
    .map((row) => {
      const stage = stageById.get(row.stageId);
      return {
        stageId: row.stageId,
        name: stage?.name ?? '',
        color: stage?.color ?? 'slate',
        position: stage?.position ?? 0,
        probability: stage?.probability ?? 0,
        count: row.openCount,
        valueMinor: row.openValueMinor,
        weightedMinor: row.weightedMinor,
      };
    })
    .filter((row) => row.name !== '')
    .sort((a, b) => a.position - b.position);

  const byOwner: OwnerForecast[] = raw.owners
    .map((row) => {
      const member = row.userId ? memberById.get(row.userId) : undefined;
      const forecastMinor = row.wonMinor + row.weightedMinor;
      const targetMinor = row.targetMinor ?? 0;
      return {
        userId: row.userId,
        name: member?.name ?? '',
        role: member?.role ?? null,
        targetMinor: row.targetMinor,
        wonMinor: row.wonMinor,
        wonCount: row.wonCount,
        weightedMinor: row.weightedMinor,
        openCount: row.openCount,
        forecastMinor,
        attainmentPct: percentOf(forecastMinor, targetMinor),
        gapMinor: targetMinor > 0 ? targetMinor - forecastMinor : null,
      };
    })
    .sort((a, b) => b.forecastMinor - a.forecastMinor);

  const forecastMinor = raw.wonMinor + raw.weightedMinor;
  const targetMinor = raw.targetMinor ?? 0;

  return {
    won: { count: raw.wonCount, valueMinor: raw.wonMinor },
    lost: { count: raw.lostCount, valueMinor: raw.lostMinor },
    open: {
      count: raw.openCount,
      valueMinor: raw.openValueMinor,
      weightedMinor: raw.weightedMinor,
    },
    openNoCloseDate: {
      count: raw.openNoDateCount,
      valueMinor: raw.openNoDateValueMinor,
      weightedMinor: raw.openNoDateWeightedMinor,
    },
    openOtherMonth: {
      count: raw.openOtherMonthCount,
      valueMinor: raw.openOtherMonthValueMinor,
      weightedMinor: raw.openOtherMonthWeightedMinor,
    },
    wonEarlier: { count: raw.wonEarlierCount, valueMinor: raw.wonEarlierMinor },
    byStage,
    byOwner,
    forecastMinor,
    targetMinor,
    gapMinor: targetMinor - forecastMinor,
    attainmentPct: percentOf(forecastMinor, targetMinor),
    hasDeals: raw.tenantDealCount > 0,
    hasTargets: targetMinor > 0,
    tenantDealCount: raw.tenantDealCount,
  };
}
