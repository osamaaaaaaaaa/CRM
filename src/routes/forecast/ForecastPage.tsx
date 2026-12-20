import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatMoneyEGP, minorToEgpInput, parseEgpToMinor } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import {
  useCollectedInRangeQuery,
  useDeleteTargetMutation,
  useForecastSnapshotQuery,
  useMonthTargetsQuery,
  useSaveTargetMutation,
} from '../../features/forecast/queries';
import { toForecastResult } from '../../features/forecast/snapshot';
import { reconcileForecast, type OwnerForecast } from '../../features/forecast/forecast';
import {
  monthBounds,
  monthKeyOf,
  monthLabel,
  monthProgressPct,
  shiftMonthKey,
} from '../../features/forecast/month';
import { useReportSnapshotQuery } from '../../features/reports/queries';
import { useStagesQuery } from '../../features/deals/queries';
import { useTeamQuery } from '../../features/team/queries';
import { personName } from '../../features/team/names';
import { useCollectionsTotalsQuery } from '../../features/collections/queries';
import { todayInCairo } from '../../features/invoices/status';
import { useNow } from '../../features/reminders/useNow';
import { getStageDotClass } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type Tab = 'forecast' | 'targets';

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

function AttainmentBar({ percent }: { percent: number | null }) {
  if (percent === null) {
    return <span className="text-[11px] text-slate-400">{ar.forecast.attainmentNone}</span>;
  }
  const capped = Math.max(0, Math.min(100, percent));
  const tone = percent >= 100 ? 'bg-emerald-500' : percent >= 60 ? 'bg-blue-500' : 'bg-amber-500';
  return (
    <div className="space-y-1">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${capped}%` }} />
      </div>
      <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
        {fillTemplate(ar.forecast.attainmentValue, { percent })}
      </p>
    </div>
  );
}

interface ForecastPageProps {
  tenantRole: string | null;
}

export function ForecastPage({ tenantRole }: ForecastPageProps) {
  const now = useNow(60_000);
  const { notify } = useToast();

  const [tab, setTab] = useState<Tab>('forecast');
  const [monthKey, setMonthKey] = useState(() => monthKeyOf(now));
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // The save speaks in the row it belongs to: a refusal used to be invisible here.
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ userId: string; message: string } | null>(null);
  const [rowSaved, setRowSaved] = useState<string | null>(null);
  const targetInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const bounds = useMemo(() => monthBounds(monthKey), [monthKey]);

  const snapshotQuery = useForecastSnapshotQuery(bounds.fromKey, bounds.toKey);
  const targetsQuery = useMonthTargetsQuery(monthKey, bounds.fromKey, bounds.toKey);
  const stagesQuery = useStagesQuery();
  const teamQuery = useTeamQuery();
  const reportQuery = useReportSnapshotQuery(bounds.fromIso, bounds.toIso);
  const collectedQuery = useCollectedInRangeQuery(bounds.fromIso, bounds.toIso);
  const collectionsQuery = useCollectionsTotalsQuery(todayInCairo(now));

  const saveTarget = useSaveTargetMutation();
  const deleteTarget = useDeleteTargetMutation();

  const canSetTargets = tenantRole === 'owner' || tenantRole === 'admin';

  const members = useMemo(
    () =>
      (teamQuery.data ?? [])
        .filter((member) => member.status === 'active')
        .map((member) => ({ userId: member.user_id, name: personName(member), role: member.role })),
    [teamQuery.data]
  );

  const stages = stagesQuery.data ?? [];
  const targets = targetsQuery.data ?? [];

  /**
   * The month comes from `forecast_snapshot`, summed in the database. The screen used to add
   * every deal in the tenant up in the browser, which is a wrong forecast the moment a tenant
   * has more deals than the fetch cap. Until the function answers, the screen shows nothing
   * rather than a number it cannot compute honestly.
   */
  const forecast = useMemo(
    () => (snapshotQuery.data ? toForecastResult(snapshotQuery.data, stages, members) : null),
    [snapshotQuery.data, stages, members]
  );

  /**
   * The same month from `report_snapshot`, the function the reports screen reads. Two different
   * functions over the same data, so the check on the page is a real comparison.
   */
  const reportWonMinor = reportQuery.data?.snapshot.summary.wonValueMinor ?? null;

  const reconciliation = useMemo(
    () => (forecast ? reconcileForecast(forecast, reportWonMinor ?? -1) : null),
    [forecast, reportWonMinor]
  );

  const collectedThisMonth = collectedQuery.data?.collectedMinor ?? null;
  const collections = collectionsQuery.data;

  const targetByUser = useMemo(
    () => new Map(targets.map((target) => [target.user_id, target])),
    [targets]
  );

  const firstError =
    snapshotQuery.error ??
    stagesQuery.error ??
    targetsQuery.error ??
    teamQuery.error ??
    reportQuery.error ??
    collectedQuery.error ??
    collectionsQuery.error ??
    null;

  if (
    snapshotQuery.isLoading ||
    stagesQuery.isLoading ||
    targetsQuery.isLoading ||
    reportQuery.isLoading ||
    collectedQuery.isLoading ||
    collectionsQuery.isLoading
  ) {
    return <LoadingState />;
  }
  if (firstError) {
    if (isPermissionError(firstError)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(firstError)}
        onRetry={() => {
          void snapshotQuery.refetch();
          void stagesQuery.refetch();
          void targetsQuery.refetch();
          void reportQuery.refetch();
          void collectedQuery.refetch();
          void collectionsQuery.refetch();
        }}
      />
    );
  }

  if (!forecast) return <LoadingState />;

  /**
   * The value the person actually typed.
   *
   * The draft map is the controlled value, but the input itself is read first: a keystroke that
   * arrived without a re-render (or a draft keyed by a different id) used to make this function
   * see an empty string, take the «nothing to save» path and return without a word.
   */
  function amountFor(row: OwnerForecast): string {
    const typed = targetInputs.current[row.userId ?? '']?.value;
    if (typeof typed === 'string') return typed;
    const raw = drafts[row.userId ?? ''];
    if (raw !== undefined) return raw;
    return row.targetMinor === null ? '' : minorToEgpInput(row.targetMinor);
  }

  function handleSave(row: OwnerForecast) {
    if (!row.userId) {
      const message = ar.forecast.missingMember;
      setRowError({ userId: '', message });
      notify(message);
      return;
    }
    const userId = row.userId;
    const existing = targetByUser.get(userId);
    const value = amountFor(row).trim();
    const minor = value === '' ? null : parseEgpToMinor(value);

    setRowError(null);
    setRowSaved(null);

    if (minor === null && value !== '') {
      const message = ar.forecast.invalidAmount;
      setRowError({ userId, message });
      notify(message);
      return;
    }

    if (minor === null) {
      if (!existing) {
        const message = ar.forecast.missingAmount;
        setRowError({ userId, message });
        notify(message);
        return;
      }
      setRowBusy(userId);
      deleteTarget.mutate(existing.id, {
        onSuccess: () => {
          notify(ar.forecast.clearedTarget);
          setDrafts((prev) => ({ ...prev, [userId]: '' }));
        },
        onError: (error) => {
          const message = mapErrorToArabic(error, 'save');
          setRowError({ userId, message });
          notify(message);
        },
        onSettled: () => setRowBusy(null),
      });
      return;
    }

    setRowBusy(userId);
    saveTarget.mutate(
      {
        user_id: userId,
        period_start: `${monthKey}-01`,
        target_minor: minor,
        note: null,
      },
      {
        onSuccess: () => {
          notify(ar.forecast.savedTarget);
          setRowSaved(userId);
          setDrafts((prev) => ({ ...prev, [userId]: String(minor / 100) }));
        },
        onError: (error) => {
          const message = mapErrorToArabic(error, 'save');
          setRowError({ userId, message });
          notify(message);
        },
        onSettled: () => setRowBusy(null),
      }
    );
  }

  const noMonthData = !forecast.hasDeals && !forecast.hasTargets;
  const monthEmptyCard =
    forecast.tenantDealCount === 0 && !forecast.hasTargets
      ? ar.forecast.emptyTenant
      : ar.forecast.emptyMonth;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{ar.forecast.title}</h2>
          <p className="text-xs text-slate-500">{ar.forecast.subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            aria-label={ar.forecast.monthPrev}
            onClick={() => setMonthKey((key) => shiftMonthKey(key, -1))}
          >
            <span className="rtl:-scale-x-100">›</span>
          </Button>
          <span className="min-w-28 text-center text-sm font-bold text-slate-900">
            {monthLabel(monthKey)}
          </span>
          <Button
            variant="secondary"
            size="sm"
            aria-label={ar.forecast.monthNext}
            onClick={() => setMonthKey((key) => shiftMonthKey(key, 1))}
          >
            <span className="rtl:-scale-x-100">‹</span>
          </Button>
          {monthKey !== monthKeyOf(now) ? (
            <Button variant="ghost" size="sm" onClick={() => setMonthKey(monthKeyOf(now))}>
              {ar.forecast.monthNow}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['forecast', 'targets'] as const).map((key) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(key)}
              className={`h-9 rounded-md border px-3 text-xs font-semibold transition-all active:scale-95 cursor-pointer ${
                active
                  ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {ar.forecast.tabs[key]}
            </button>
          );
        })}
      </div>

      {noMonthData ? (
        <EmptyState message={monthEmptyCard} />
      ) : tab === 'forecast' ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={ar.forecast.kpiForecast}
              accent="border-t-blue-500"
              value={<AnimatedCurrency amountMinor={forecast.forecastMinor} />}
              hint={ar.forecast.kpiForecastHint}
            />
            <KpiCard
              label={ar.forecast.kpiWon}
              accent="border-t-emerald-500"
              value={<AnimatedCurrency amountMinor={forecast.won.valueMinor} />}
              hint={fillTemplate(ar.forecast.kpiWonHint, { count: forecast.won.count })}
            />
            <KpiCard
              label={ar.forecast.kpiTarget}
              accent="border-t-sky-500"
              value={
                forecast.targetMinor > 0 ? (
                  <AnimatedCurrency amountMinor={forecast.targetMinor} />
                ) : (
                  ar.forecast.kpiTargetNone
                )
              }
              hint={fillTemplate(ar.forecast.kpiTargetHint, { count: targets.length })}
            />
            <KpiCard
              label={ar.forecast.kpiGap}
              accent={forecast.gapMinor > 0 ? 'border-t-amber-500' : 'border-t-emerald-500'}
              value={
                forecast.targetMinor > 0 ? (
                  forecast.gapMinor >= 0 ? (
                    <AnimatedCurrency amountMinor={forecast.gapMinor} />
                  ) : (
                    <AnimatedCurrency amountMinor={-forecast.gapMinor} />
                  )
                ) : (
                  ar.forecast.attainmentNone
                )
              }
              hint={
                forecast.targetMinor <= 0
                  ? ar.forecast.kpiGapNone
                  : forecast.gapMinor >= 0
                    ? fillTemplate(ar.forecast.kpiGapHint, {
                        percent: forecast.attainmentPct ?? 0,
                      })
                    : fillTemplate(ar.forecast.kpiGapOver, {
                        value: formatMoneyEGP(-forecast.gapMinor),
                      })
              }
            />
          </div>

          <div className="crm-card space-y-1.5 rounded-xl p-4">
            <p className="text-xs font-bold text-slate-900">{ar.forecast.weightingTitle}</p>
            <p className="text-xs leading-relaxed text-slate-600">{ar.forecast.weightingNote}</p>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {fillTemplate(ar.forecast.weightingExample, {
                amount: formatMoneyEGP(100_000_00),
                percent: 65,
                weighted: formatMoneyEGP(65_000_00),
              })}
            </p>
          </div>

          <p
            className={`text-[11px] leading-relaxed ${
              reconciliation?.ok ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {reconciliation === null
              ? ar.forecast.reconcilePending
              : reconciliation.ok
                ? fillTemplate(ar.forecast.reconcileOk, {
                    won: formatMoneyEGP(forecast.won.valueMinor),
                  })
                : ar.forecast.reconcileFailed}
          </p>

          <div className="crm-card overflow-hidden rounded-xl">
            <div className="border-b border-slate-100 p-4">
              <h3 className="text-sm font-bold text-slate-900">{ar.forecast.stageTitle}</h3>
              <p className="text-xs text-slate-500">{ar.forecast.stageSubtitle}</p>
            </div>
            {forecast.byStage.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">{ar.forecast.stageEmpty}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.forecast.columns.stage}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.forecast.columns.probability}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.forecast.columns.deals}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.forecast.columns.value}
                      </th>
                      <th className="px-4 py-3 font-semibold text-start">
                        {ar.forecast.columns.weighted}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {forecast.byStage.map((row) => (
                      <tr key={row.stageId} className="transition-colors hover:bg-blue-50/35">
                        <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                          <span className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${getStageDotClass(row.color)}`}
                            />
                            {row.name}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                          {fillTemplate(ar.forecast.probabilityValue, { percent: row.probability })}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                          {row.count}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700 tabular-nums">
                          {formatMoneyEGP(row.valueMinor)}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-blue-700 tabular-nums">
                          {formatMoneyEGP(row.weightedMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {forecast.openNoCloseDate.count +
            forecast.openOtherMonth.count +
            forecast.wonEarlier.count >
          0 ? (
            <div className="crm-card space-y-2 rounded-xl p-4">
              <h3 className="text-sm font-bold text-slate-900">{ar.forecast.unallocatedTitle}</h3>
              {forecast.openNoCloseDate.count > 0 ? (
                <p className="text-xs text-slate-600">
                  {ar.forecast.noCloseDate}:{' '}
                  {fillTemplate(ar.forecast.bucketLine, {
                    count: forecast.openNoCloseDate.count,
                    value: formatMoneyEGP(forecast.openNoCloseDate.valueMinor),
                    weighted: formatMoneyEGP(forecast.openNoCloseDate.weightedMinor),
                  })}
                </p>
              ) : null}
              {forecast.openOtherMonth.count > 0 ? (
                <p className="text-xs text-slate-600">
                  {ar.forecast.otherMonth}:{' '}
                  {fillTemplate(ar.forecast.bucketLine, {
                    count: forecast.openOtherMonth.count,
                    value: formatMoneyEGP(forecast.openOtherMonth.valueMinor),
                    weighted: formatMoneyEGP(forecast.openOtherMonth.weightedMinor),
                  })}
                </p>
              ) : null}
              {forecast.wonEarlier.count > 0 ? (
                <p className="text-xs text-slate-600">
                  {ar.forecast.wonEarlier}:{' '}
                  {fillTemplate(ar.forecast.bucketLinePlain, {
                    count: forecast.wonEarlier.count,
                    value: formatMoneyEGP(forecast.wonEarlier.valueMinor),
                  })}
                  <span className="text-slate-400"> — {ar.forecast.wonEarlierNote}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="crm-card space-y-2 rounded-xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{ar.forecast.cashTitle}</h3>
                <p className="text-xs text-slate-500">{ar.forecast.cashSubtitle}</p>
              </div>
              <Link
                to="/collections"
                className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
              >
                {ar.forecast.cashLink}
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  {ar.forecast.cashCollected}
                </p>
                <p className="text-sm font-bold text-slate-900 tabular-nums">
                  {collectedThisMonth === null ? '—' : formatMoneyEGP(collectedThisMonth)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold text-slate-500">
                  {ar.forecast.cashOutstanding}
                </p>
                <p className="text-sm font-bold text-slate-900 tabular-nums">
                  {collections ? formatMoneyEGP(collections.outstandingMinor) : '—'}
                </p>
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">{ar.forecast.basisNote}</p>
        </>
      ) : (
        <>
          <div className="crm-card space-y-1.5 rounded-xl p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{ar.forecast.targetsTitle}</h3>
                <p className="text-xs text-slate-500">{ar.forecast.targetsSubtitle}</p>
              </div>
              <p className="text-[11px] font-semibold text-slate-500">
                {fillTemplate(ar.forecast.paceNote, {
                  percent: monthProgressPct(now, monthKey),
                })}
              </p>
            </div>
            {!canSetTargets ? (
              <p className="text-[11px] text-amber-700">{ar.forecast.targetsReadOnly}</p>
            ) : null}
            {!forecast.hasTargets ? (
              <p className="text-[11px] text-slate-500">{ar.forecast.noTargets}</p>
            ) : null}
          </div>

          <div className="crm-card overflow-hidden rounded-xl">
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-start">
                      {ar.forecast.columnsTargets.member}
                    </th>
                    <th className="px-4 py-3 font-semibold text-start">
                      {ar.forecast.columnsTargets.target}
                    </th>
                    <th className="px-4 py-3 font-semibold text-start">
                      {ar.forecast.columnsTargets.achieved}
                    </th>
                    <th className="px-4 py-3 font-semibold text-start">
                      {ar.forecast.columnsTargets.forecast}
                    </th>
                    <th className="px-4 py-3 font-semibold text-start">
                      {ar.forecast.columnsTargets.gap}
                    </th>
                    <th className="px-4 py-3 font-semibold text-start">
                      {ar.forecast.columnsTargets.attainment}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {forecast.byOwner.map((row) => (
                    <tr key={row.userId ?? 'unassigned'} className="hover:bg-blue-50/35">
                      <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                        <span dir="ltr" className="block truncate">
                          {row.name ||
                            (row.userId === null
                              ? ar.forecast.unassignedOwner
                              : ar.forecast.unknownOwner)}
                        </span>
                        <span className="text-[11px] font-normal text-slate-400">
                          {row.userId === null ? '' : (row.role ?? '')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {row.userId === null ? (
                          <span className="text-xs text-slate-400">{ar.forecast.noTarget}</span>
                        ) : canSetTargets ? (
                          <div className="flex items-end gap-1.5">
                            <input
                              aria-label={ar.forecast.targetLabel}
                              name={`target-${row.userId}`}
                              type="number"
                              min="0"
                              step="1000"
                              dir="ltr"
                              placeholder={ar.forecast.targetLabel}
                              className="h-8 w-28 rounded-md border border-slate-200 bg-white px-2.5 text-xs tabular-nums text-slate-900 shadow-2xs transition-colors hover:border-slate-300 focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none"
                              ref={(element) => {
                                targetInputs.current[row.userId ?? ''] = element;
                              }}
                              value={
                                drafts[row.userId] ??
                                (row.targetMinor === null ? '' : minorToEgpInput(row.targetMinor))
                              }
                              onChange={(event) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [row.userId ?? '']: event.target.value,
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={rowBusy === row.userId}
                              onClick={() => handleSave(row)}
                            >
                              {ar.forecast.saveTarget}
                            </Button>
                            {rowSaved === row.userId ? (
                              <span className="text-[11px] font-medium text-emerald-700">
                                {ar.forecast.savedInline}
                              </span>
                            ) : null}
                            {rowError?.userId === row.userId ? (
                              <p className="basis-full text-[11px] font-medium text-rose-600">
                                {rowError.message}
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-slate-700 tabular-nums">
                            {row.targetMinor === null
                              ? ar.forecast.noTarget
                              : formatMoneyEGP(row.targetMinor)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 tabular-nums">
                        {formatMoneyEGP(row.wonMinor)}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-blue-700 tabular-nums">
                        {formatMoneyEGP(row.forecastMinor)}
                      </td>
                      <td
                        className={`px-4 py-3 text-xs font-medium tabular-nums ${
                          row.gapMinor === null
                            ? 'text-slate-400'
                            : row.gapMinor > 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {row.gapMinor === null
                          ? ar.forecast.attainmentNone
                          : formatMoneyEGP(row.gapMinor)}
                      </td>
                      <td className="px-4 py-3">
                        <AttainmentBar percent={row.attainmentPct} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-slate-100 md:hidden">
              {forecast.byOwner.map((row) => (
                <li key={row.userId ?? 'unassigned'} className="space-y-2 p-4">
                  <p dir="ltr" className="truncate text-xs font-bold text-slate-900 text-start">
                    {row.name ||
                      (row.userId === null
                        ? ar.forecast.unassignedOwner
                        : ar.forecast.unknownOwner)}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <p className="text-slate-400">{ar.forecast.columnsTargets.target}</p>
                      {row.userId !== null && canSetTargets ? (
                        <div className="mt-1 flex items-end gap-1.5">
                          <input
                            aria-label={ar.forecast.targetLabel}
                            name={`target-m-${row.userId}`}
                            type="number"
                            min="0"
                            step="1000"
                            dir="ltr"
                            placeholder={ar.forecast.targetLabel}
                            className="h-8 w-24 rounded-md border border-slate-200 bg-white px-2 text-xs tabular-nums text-slate-900 shadow-2xs focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none"
                            ref={(element) => {
                              targetInputs.current[row.userId ?? ''] = element;
                            }}
                            value={
                              drafts[row.userId] ??
                              (row.targetMinor === null ? '' : minorToEgpInput(row.targetMinor))
                            }
                            onChange={(event) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [row.userId ?? '']: event.target.value,
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={rowBusy === row.userId}
                            onClick={() => handleSave(row)}
                          >
                            {ar.forecast.saveTarget}
                          </Button>
                          {rowSaved === row.userId ? (
                            <span className="text-[11px] font-medium text-emerald-700">
                              {ar.forecast.savedInline}
                            </span>
                          ) : null}
                          {rowError?.userId === row.userId ? (
                            <p className="basis-full text-[11px] font-medium text-rose-600">
                              {rowError.message}
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <p className="font-semibold text-slate-700 tabular-nums">
                          {row.targetMinor === null
                            ? ar.forecast.noTarget
                            : formatMoneyEGP(row.targetMinor)}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-slate-400">{ar.forecast.columnsTargets.achieved}</p>
                      <p className="font-semibold text-slate-700 tabular-nums">
                        {formatMoneyEGP(row.wonMinor)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">{ar.forecast.columnsTargets.forecast}</p>
                      <p className="font-bold text-blue-700 tabular-nums">
                        {formatMoneyEGP(row.forecastMinor)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">{ar.forecast.columnsTargets.gap}</p>
                      <p className="font-semibold text-slate-700 tabular-nums">
                        {row.gapMinor === null
                          ? ar.forecast.attainmentNone
                          : formatMoneyEGP(row.gapMinor)}
                      </p>
                    </div>
                  </div>
                  <AttainmentBar percent={row.attainmentPct} />
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
