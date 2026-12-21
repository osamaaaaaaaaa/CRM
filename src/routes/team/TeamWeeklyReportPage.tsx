import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useNow } from '../../features/reminders/useNow';
import { todayInCairo } from '../../features/invoices/status';
import { useTeamQuery } from '../../features/team/queries';
import { useTeamPerformanceQuery } from '../../features/performance/queries';
import { toTeamRows } from '../../features/performance/ranking';
import { scoreTeam } from '../../features/performance/score';
import {
  buildWeeklyFacts,
  shiftWeekKey,
  weekBounds,
  weekStartKey,
  weeklyReport,
  weeklyReportText,
} from '../../features/performance/weekly';
import { downloadBlob } from '../../features/accounting/files';
import { Button } from '../../components/ui/Button';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { useToast } from '../../components/ui/useToast';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

/**
 * تقرير الأسبوع: the week in sentences, for the manager.
 *
 * The screen renders exactly the text the report holds, so what is read here, what is copied
 * and what is downloaded are the same words. Every figure in them was counted from the same
 * payload the performance screen shows.
 */
export function TeamWeeklyReportPage() {
  const now = useNow(60_000);
  const { notify } = useToast();
  const todayKey = todayInCairo(now);
  const thisWeek = weekStartKey(todayKey);
  const [weekKey, setWeekKey] = useState(() => shiftWeekKey(thisWeek, -1));
  const bounds = useMemo(() => weekBounds(weekKey), [weekKey]);

  const performanceQuery = useTeamPerformanceQuery(bounds.fromKey, bounds.toKey, todayKey);
  const teamQuery = useTeamQuery();

  const rows = useMemo(
    () => toTeamRows(performanceQuery.data, teamQuery.data, now, t.performance.unnamed),
    [performanceQuery.data, teamQuery.data, now]
  );
  const scores = useMemo(() => scoreTeam(rows), [rows]);
  const report = useMemo(() => {
    const facts = buildWeeklyFacts({
      rows,
      scores,
      stalled: performanceQuery.data?.stalled,
      fromKey: bounds.fromKey,
      toKey: bounds.toKey,
      periodLabel: fillTemplate(t.performance.weekly.periodLabel, {
        from: formatCairoDate(bounds.fromKey),
        to: formatCairoDate(bounds.toKey),
      }),
    });
    return { facts, rendered: weeklyReport(facts) };
  }, [rows, scores, performanceQuery.data, bounds]);

  const text = useMemo(() => weeklyReportText(report.rendered), [report]);

  if (teamQuery.isLoading || performanceQuery.isLoading) return <LoadingState />;

  const error = performanceQuery.error ?? teamQuery.error;
  if (error) {
    if (isPermissionError(error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(error)}
        onRetry={() => {
          void performanceQuery.refetch();
          void teamQuery.refetch();
        }}
      />
    );
  }

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(text);
      notify(t.performance.weekly.copied);
    } catch {
      notify(t.performance.weekly.copyFailed);
    }
  }

  function downloadReport() {
    try {
      downloadBlob(
        new Blob([text], { type: 'text/plain;charset=utf-8' }),
        `${t.performance.weekly.title}-${bounds.fromKey}.txt`
      );
      notify(t.performance.report.exported);
    } catch {
      notify(t.performance.report.exportFailed);
    }
  }

  return (
    <section className="mx-auto max-w-3xl space-y-4">
      <Link
        to="/team/performance"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
      >
        <ArrowBackIcon />
        {t.performance.member.back}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900">{t.performance.weekly.title}</h1>
          <p className="text-xs text-slate-500">{t.performance.weekly.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            aria-label={t.performance.weekly.prevWeek}
            onClick={() => setWeekKey((key) => shiftWeekKey(key, -1))}
          >
            <span className="rtl:-scale-x-100">›</span>
          </Button>
          <span className="min-w-44 text-center text-xs font-bold text-slate-900 tabular-nums">
            {report.rendered.period}
          </span>
          <Button
            variant="secondary"
            size="sm"
            aria-label={t.performance.weekly.nextWeek}
            disabled={weekKey >= thisWeek}
            onClick={() => setWeekKey((key) => shiftWeekKey(key, 1))}
          >
            <span className="rtl:-scale-x-100">‹</span>
          </Button>
          {weekKey !== shiftWeekKey(thisWeek, -1) ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setWeekKey(shiftWeekKey(thisWeek, -1))}
            >
              {t.performance.weekly.lastWeek}
            </Button>
          ) : null}
        </div>
      </div>

      <article className="crm-card rounded-xl p-5">
        {report.rendered.sections.map((section) => (
          <div
            key={section.key}
            className="border-t border-slate-100 py-3 first:border-t-0 first:pt-0"
          >
            <h2 className="text-xs font-bold text-slate-500">{section.title}</h2>
            {section.lines.map((line, index) => (
              <p
                key={`${section.key}-${index}`}
                className="mt-1.5 text-sm leading-relaxed text-slate-800"
              >
                {line}
              </p>
            ))}
          </div>
        ))}
      </article>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => void copyReport()}>
          {t.performance.weekly.copy}
        </Button>
        <Button variant="secondary" size="sm" onClick={downloadReport}>
          {t.performance.weekly.download}
        </Button>
      </div>

      <div className="crm-card rounded-xl border-t-3 border-t-emerald-500 p-4">
        <h2 className="text-sm font-bold text-slate-900">{t.performance.weekly.groundTitle}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
          {t.performance.weekly.ground}
        </p>
      </div>

      <div className="crm-card rounded-xl border-t-3 border-t-amber-500 p-4">
        <h2 className="text-sm font-bold text-slate-900">{t.performance.weekly.arrivalTitle}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
          {t.performance.weekly.arrival}
        </p>
      </div>
    </section>
  );
}
