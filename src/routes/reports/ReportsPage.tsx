import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { formatSourceLabel } from '../../lib/options';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useReportSnapshotQuery } from '../../features/reports/queries';
import { useStagesQuery } from '../../features/deals/queries';
import { useNow } from '../../features/reminders/useNow';
import { useTenantModules } from '../../features/modules/api';
import {
  RANGE_PRESETS,
  bucketSizeForDays,
  cairoDayStartIso,
  resolveRange,
  type RangePreset,
} from '../../features/reports/range';
import { reportFromSnapshot } from '../../features/reports/aggregate';
import { getStageDotClass } from '../../components/ui/Badge';
import { BarChart } from '../../components/ui/BarChart';
import { DateField } from '../../components/ui/DateField';
import { AnimatedCurrency, AnimatedNumber } from '../../components/ui/Motion';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

function KpiCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  accent: string;
}) {
  return (
    <div className={`crm-card rounded-xl border-t-3 p-5 space-y-2 ${accent}`}>
      <p className="text-xs font-semibold leading-snug text-slate-500">{label}</p>
      <p className="text-xl font-bold text-slate-900 sm:text-2xl">{value}</p>
      <p className="text-[11px] leading-relaxed text-slate-400">{hint}</p>
    </div>
  );
}

function SectionHeader({
  title,
  subtitle,
  linkTo,
  linkLabel,
}: {
  title: string;
  subtitle: string;
  linkTo: string;
  linkLabel: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      <Link
        to={linkTo}
        className="shrink-0 text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
      >
        {linkLabel}
      </Link>
    </div>
  );
}

export function ReportsPage() {
  const now = useNow(60_000);
  const stagesQuery = useStagesQuery();
  const { isEnabled } = useTenantModules();

  const [preset, setPreset] = useState<RangePreset>('last_30');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const bounds = useMemo(
    () => resolveRange(preset, now, { from: customFrom, to: customTo }),
    [preset, now, customFrom, customTo]
  );
  const bucketSize = bucketSizeForDays(bounds.days);

  const snapshotQuery = useReportSnapshotQuery(bounds.fromIso, bounds.toIso);

  const report = useMemo(
    () =>
      reportFromSnapshot(
        snapshotQuery.data?.snapshot ?? {
          summary: {
            leads: 0,
            deals: 0,
            openValueMinor: 0,
            weightedMinor: 0,
            wonCount: 0,
            wonValueMinor: 0,
            lostCount: 0,
            conversionPct: null,
          },
          pipeline: [],
          sources: [],
          funnel: { leads: 0, engaged: 0, deal: 0, won: 0 },
          hasData: false,
        },
        snapshotQuery.data?.days ?? [],
        bounds,
        bucketSize
      ),
    [snapshotQuery.data, bounds, bucketSize]
  );

  if (snapshotQuery.isLoading || stagesQuery.isLoading) return <LoadingState />;

  const firstError = snapshotQuery.error ?? stagesQuery.error;
  if (firstError) {
    if (isPermissionError(firstError)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(firstError)}
        onRetry={() => {
          void snapshotQuery.refetch();
          void stagesQuery.refetch();
        }}
      />
    );
  }

  const totalRows = report.summary.leads + report.summary.deals;
  const maxStageValue = report.pipeline.reduce(
    (highest, row) => Math.max(highest, row.valueMinor),
    0
  );
  const funnelStart = report.funnel[0]?.count ?? 0;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.reports.title}</h2>
          <p className="text-xs text-slate-500">{ar.reports.subtitle}</p>
        </div>
        {isEnabled('projects') ? (
          <Link
            to="/reports/developer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
          >
            <span>{ar.reports.developer.title}</span>
          </Link>
        ) : null}
      </div>

      <div className="crm-card rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">{ar.reports.rangeLabel}</span>
          <div className="flex flex-wrap gap-1.5">
            {RANGE_PRESETS.map((key) => {
              const active = key === preset;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPreset(key)}
                  className={`h-8 rounded-md border px-2.5 text-[11px] font-semibold transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ar.reports.presets[key]}
                </button>
              );
            })}
          </div>
        </div>

        {preset === 'custom' ? (
          <div className="mt-3 grid max-w-sm grid-cols-2 gap-2">
            <DateField label={ar.reports.customFrom} value={customFrom} onChange={setCustomFrom} />
            <DateField label={ar.reports.customTo} value={customTo} onChange={setCustomTo} />
          </div>
        ) : null}

        <p className="mt-2 text-[11px] text-slate-400">
          {fillTemplate(ar.reports.rangeSummary, {
            from: formatCairoDate(bounds.fromIso),
            to: formatCairoDate(cairoDayStartIso(bounds.toKey)),
            days: bounds.days,
          })}
        </p>
      </div>

      {totalRows === 0 ? (
        <EmptyState message={ar.reports.emptyTenant} />
      ) : !report.hasData ? (
        <EmptyState message={ar.reports.emptyRange} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={ar.reports.kpiLeads}
              accent="border-t-sky-500"
              value={<AnimatedNumber value={report.summary.leads} />}
              hint={fillTemplate(ar.reports.kpiLeadsHint, { deals: report.summary.deals })}
            />
            <KpiCard
              label={ar.reports.kpiOpenValue}
              accent="border-t-blue-600"
              value={<AnimatedCurrency amountMinor={report.summary.openValueMinor} />}
              hint={fillTemplate(ar.reports.kpiOpenValueHint, {
                value: formatMoneyEGP(report.summary.weightedMinor),
              })}
            />
            <KpiCard
              label={ar.reports.kpiWonValue}
              accent="border-t-emerald-500"
              value={<AnimatedCurrency amountMinor={report.summary.wonValueMinor} />}
              hint={fillTemplate(ar.reports.kpiWonValueHint, { count: report.summary.wonCount })}
            />
            <KpiCard
              label={ar.reports.kpiConversion}
              accent="border-t-blue-500"
              value={
                report.summary.conversionPct === null
                  ? '—'
                  : `${report.summary.conversionPct}${ar.common.percentUnit}`
              }
              hint={
                report.summary.conversionPct === null
                  ? ar.reports.kpiConversionNone
                  : fillTemplate(ar.reports.kpiConversionHint, {
                      won: report.funnel[3]?.count ?? 0,
                      leads: report.summary.leads,
                    })
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="crm-card rounded-xl p-5 space-y-4">
              <SectionHeader
                title={ar.reports.pipelineTitle}
                subtitle={ar.reports.pipelineSubtitle}
                linkTo="/deals"
                linkLabel={ar.reports.pipelineViewAll}
              />
              {report.summary.deals === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  {ar.reports.pipelineEmpty}
                </p>
              ) : (
                <div className="space-y-3.5">
                  {report.pipeline.map((row) => {
                    const widthPct =
                      row.valueMinor > 0 && maxStageValue > 0
                        ? Math.max(Math.round((row.valueMinor / maxStageValue) * 100), 4)
                        : 0;
                    return (
                      <div key={row.stageId} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                          <span className="flex min-w-0 items-center gap-2 font-semibold text-slate-700">
                            <span
                              className={`h-2.5 w-2.5 shrink-0 rounded-full ${getStageDotClass(
                                row.color
                              )}`}
                            />
                            <span className="truncate">{row.name}</span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-500">
                              {row.count}
                            </span>
                            {row.isWon ? (
                              <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">
                                {ar.reports.stageWonTag}
                              </span>
                            ) : null}
                            {row.isLost ? (
                              <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700">
                                {ar.reports.stageLostTag}
                              </span>
                            ) : null}
                          </span>
                          <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                            <span className="font-semibold tabular-nums text-slate-900">
                              {formatMoneyEGP(row.valueMinor)}
                            </span>
                            {!row.isWon && !row.isLost ? (
                              <span className="text-[11px] tabular-nums text-slate-400">
                                {fillTemplate(ar.reports.weightedShort, {
                                  value: formatMoneyEGP(row.weightedMinor),
                                })}
                              </span>
                            ) : null}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${getStageDotClass(row.color)}`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="crm-card rounded-xl p-5 space-y-4">
              <SectionHeader
                title={ar.reports.sourceTitle}
                subtitle={ar.reports.sourceSubtitle}
                linkTo="/leads"
                linkLabel={ar.reports.sourcesViewAll}
              />
              {report.sources.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">{ar.reports.sourcesEmpty}</p>
              ) : (
                <div className="space-y-3.5">
                  {report.sources.map((row) => (
                    <div key={row.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="min-w-0 truncate font-semibold text-slate-700">
                          {row.key === 'none' ? ar.reports.noSource : formatSourceLabel(row.key)}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                          {fillTemplate(ar.reports.leadsCount, { count: row.leads })}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-sky-500"
                          style={{ width: `${Math.max(row.sharePct, row.leads > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {fillTemplate(ar.reports.sourceDetail, {
                          share: row.sharePct,
                          converted: row.converted,
                          won: row.won,
                        })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="crm-card rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{ar.reports.funnelTitle}</h3>
              <p className="text-xs text-slate-500">{ar.reports.funnelSubtitle}</p>
            </div>
            {funnelStart === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">{ar.reports.funnelEmpty}</p>
            ) : (
              <div className="space-y-3">
                {report.funnel.map((step) => {
                  const widthPct =
                    step.count > 0 ? Math.max(Math.round((step.count / funnelStart) * 100), 4) : 0;
                  return (
                    <div key={step.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-slate-700">
                          {ar.reports.funnelSteps[step.key]}
                        </span>
                        <span className="flex items-center gap-2 whitespace-nowrap tabular-nums">
                          <span className="font-semibold text-slate-900">{step.count}</span>
                          {step.rateFromPrevPct !== null ? (
                            <span className="text-[11px] text-slate-400">
                              {fillTemplate(ar.reports.funnelRate, {
                                percent: step.rateFromPrevPct,
                              })}
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-blue-500"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="crm-card rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{ar.reports.trendTitle}</h3>
              <p className="text-xs text-slate-500">
                {fillTemplate(ar.reports.trendSubtitle, {
                  bucket: ar.reports.trendBuckets[report.trend.bucket],
                })}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">{ar.reports.trendLeads}</p>
                <BarChart
                  points={report.trend.points.map((point) => ({
                    key: point.key,
                    label: point.label,
                    value: point.leads,
                  }))}
                  barClass="bg-sky-500"
                  ariaLabel={ar.reports.trendLeads}
                  emptyLabel={ar.reports.trendEmpty}
                  formatValue={(value) => `${value} ${ar.reports.leadUnit}`}
                />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">{ar.reports.trendDeals}</p>
                <BarChart
                  points={report.trend.points.map((point) => ({
                    key: point.key,
                    label: point.label,
                    value: point.deals,
                  }))}
                  barClass="bg-blue-500"
                  ariaLabel={ar.reports.trendDeals}
                  emptyLabel={ar.reports.trendEmpty}
                  formatValue={(value) => `${value} ${ar.reports.dealUnit}`}
                />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">{ar.reports.trendWonValue}</p>
                <BarChart
                  points={report.trend.points.map((point) => ({
                    key: point.key,
                    label: point.label,
                    value: point.wonValueMinor,
                  }))}
                  barClass="bg-emerald-500"
                  ariaLabel={ar.reports.trendWonValue}
                  emptyLabel={ar.reports.trendEmpty}
                  formatValue={(value) => formatMoneyEGP(value)}
                />
              </div>
            </div>
          </div>

          <p className="px-1 text-[11px] leading-relaxed text-slate-400">{ar.reports.basisNote}</p>
        </>
      )}
    </section>
  );
}
