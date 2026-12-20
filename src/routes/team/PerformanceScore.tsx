import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { countPhrase } from '../../lib/plural';
import { formatMoneyEGP, formatPercent } from '../../lib/format';
import {
  publishedWeights,
  type Score,
  type ScoreBreakdownRow,
  type ScoreKey,
} from '../../features/performance/score';
import type { TeamMemberPerformance } from '../../features/performance/types';

/** The figure a metric is measured on, in the shape a person reads it. */
function metricText(key: ScoreKey, value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ar.performance.score.noValue;
  switch (key) {
    case 'dealsWon':
      return String(value);
    case 'conversion':
    case 'discipline':
      return formatPercent(value * 100);
    case 'response':
      return countPhrase(Math.round(value), ar.performance.plural.minutes);
    case 'dealValue':
      return formatMoneyEGP(value);
  }
}

/**
 * The weights, published on the screen.
 *
 * Whoever is ranked can read exactly what each part of the score is worth and what it measures,
 * and a metric the current data cannot support says so instead of quietly scoring everyone zero.
 */
export function WeightsCard({ rows }: { rows: ReadonlyArray<TeamMemberPerformance> }) {
  const weights = publishedWeights(rows);
  const missing = weights.filter((weight) => !weight.available);
  return (
    <div className="crm-card rounded-xl p-4">
      <h2 className="text-sm font-bold text-slate-900">{ar.performance.weights.title}</h2>
      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
        {ar.performance.weights.hint}
      </p>
      <ul className="mt-3 space-y-2">
        {weights.map((weight) => (
          <li key={weight.key} className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex min-w-12 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
              {fillTemplate(ar.performance.score.weightValue, { weight: weight.weight })}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800">
                {weight.label}
                {weight.available ? null : (
                  <span className="ms-1.5 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                    {ar.performance.weights.unavailable}
                  </span>
                )}
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500">{weight.hint}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] leading-relaxed text-slate-500">
        {missing.length > 0
          ? fillTemplate(ar.performance.weights.structural, {
              metrics: missing.map((weight) => weight.label).join('، '),
            })
          : ar.performance.score.volumeNote}
      </p>
    </div>
  );
}

/** The score, on its own, for a row in the roster. */
export function ScoreChip({ score }: { score: Score | undefined }) {
  if (!score) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 tabular-nums">
      {fillTemplate(ar.performance.score.of, { score: score.total })}
    </span>
  );
}

/** One member's score and what moved it: the member page's answer to «درجتي جت من إيه». */
export function ScoreCard({
  score,
  rank,
  count,
}: {
  score: Score | undefined;
  rank: number;
  count: number;
}) {
  if (!score) {
    return (
      <div className="crm-card rounded-xl p-4">
        <h2 className="text-sm font-bold text-slate-900">{ar.performance.score.title}</h2>
        <p className="mt-1 text-xs text-slate-500">{ar.performance.score.notEnough}</p>
      </div>
    );
  }
  return (
    <div className="crm-card overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-900">{ar.performance.score.title}</h2>
          <p className="text-[11px] text-slate-500">
            {fillTemplate(ar.performance.score.rankLine, {
              rank,
              count,
              score: score.total,
            })}
          </p>
        </div>
        <span className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-base font-bold text-blue-700 tabular-nums">
          {fillTemplate(ar.performance.score.of, { score: score.total })}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-[11px] text-slate-500">
              <th className="px-4 py-2 text-start font-semibold">
                {ar.performance.score.columnMetric}
              </th>
              <th className="px-2 py-2 text-start font-semibold">
                {ar.performance.score.columnWeight}
              </th>
              <th className="px-2 py-2 text-start font-semibold">
                {ar.performance.score.columnValue}
              </th>
              <th className="px-4 py-2 text-start font-semibold">
                {ar.performance.score.columnPoints}
              </th>
            </tr>
          </thead>
          <tbody>
            {score.breakdown.map((row: ScoreBreakdownRow) => (
              <tr key={row.key} className="border-t border-slate-100">
                <td className="px-4 py-2">
                  <p className="font-semibold text-slate-800">{row.label}</p>
                  <p className="text-[11px] text-slate-400">
                    {row.available
                      ? fillTemplate(ar.performance.score.shareOf, {
                          share: Math.round(row.share * 1000) / 10,
                        })
                      : ar.performance.weights.unavailable}
                  </p>
                </td>
                <td className="px-2 py-2 text-slate-600 tabular-nums">
                  {fillTemplate(ar.performance.score.weightValue, { weight: row.weight })}
                </td>
                <td className="px-2 py-2 text-slate-700 tabular-nums">
                  {metricText(row.key, row.value)}
                </td>
                <td className="px-4 py-2 font-semibold text-slate-900 tabular-nums">
                  {fillTemplate(ar.performance.score.pointsOf, {
                    points: Math.round(row.points * 10) / 10,
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
