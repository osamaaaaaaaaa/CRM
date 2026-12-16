import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { useRepPerformanceQuery } from '../../features/calls/queries';
import type { RepPerformanceRow } from '../../features/calls/types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ArrowBackIcon } from '../../components/ui/Icons';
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

function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function monthStartIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}-01`;
}

function durationLabel(seconds: number | null): string {
  if (seconds === null) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return fillTemplate(ar.calls.durationSeconds, { seconds: String(rest) });
  return fillTemplate(ar.calls.durationMinutes, {
    minutes: String(minutes),
    seconds: String(rest),
  });
}

function percent(value: number, total: number): string {
  if (total === 0) return '—';
  return `${Math.round((value / total) * 100)}%`;
}

function sum(rows: RepPerformanceRow[], pick: (row: RepPerformanceRow) => number): number {
  return rows.reduce((total, row) => total + pick(row), 0);
}

/**
 * أداء المندوبين على المكالمات: الأرقام كلها من المكالمات المتحللة بس، ولو مفيش
 * مكالمات كفاية الصفحة بتقول كده بدل ما تعرض رقم مالوش معنى.
 */
export function RepPerformancePage({ tenantRole }: { tenantRole: string | null }) {
  const [from, setFrom] = useState(monthStartIso);
  const [to, setTo] = useState(todayIso);
  const allowed = tenantRole === 'owner' || tenantRole === 'admin';
  const reportQuery = useRepPerformanceQuery(from, to, allowed);

  const rows = useMemo(
    () => (reportQuery.data ?? []).filter((row) => Number(row.calls_analysed) > 0),
    [reportQuery.data]
  );

  if (!allowed) {
    return (
      <section className="max-w-5xl mx-auto space-y-5">
        <h1 className="text-lg font-bold text-slate-900">{ar.calls.reportTitle}</h1>
        <NoPermissionState />
      </section>
    );
  }

  const analysedCalls = sum(rows, (row) => Number(row.calls_analysed));
  const objectionsTotal = sum(rows, (row) => Number(row.objections_total));
  const objectionsAnswered = sum(rows, (row) => Number(row.objections_answered));
  const leadsCalled = sum(rows, (row) => Number(row.leads_called));
  const leadsWon = sum(rows, (row) => Number(row.leads_won));
  const ratios = rows
    .map((row) => row.avg_talk_ratio)
    .filter((value): value is number => value !== null && value !== undefined);
  const avgRatio =
    ratios.length === 0
      ? null
      : Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100);
  const lengths = rows
    .map((row) => row.avg_duration_seconds)
    .filter((value): value is number => value !== null && value !== undefined);
  const avgLength =
    lengths.length === 0 ? null : Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length);

  return (
    <section className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">{ar.calls.reportTitle}</h1>
          <p className="text-xs text-slate-500">{ar.calls.reportHint}</p>
        </div>
        <Link
          to="/calls"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-2xs hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowBackIcon />
          <span>{ar.calls.backToList}</span>
        </Link>
      </div>

      <div className="crm-card rounded-xl p-4 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <Input
            label={ar.calls.from}
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="w-40">
          <Input
            label={ar.calls.to}
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        <Button variant="secondary" size="sm" onClick={() => void reportQuery.refetch()}>
          {ar.calls.refresh}
        </Button>
      </div>

      {reportQuery.isLoading ? <LoadingState /> : null}
      {reportQuery.isError ? (
        <ErrorState message={ar.calls.reportFailed} onRetry={() => void reportQuery.refetch()} />
      ) : null}

      {!reportQuery.isLoading && !reportQuery.isError && rows.length === 0 ? (
        <EmptyState
          message={ar.calls.reportEmpty}
          actionLabel={ar.calls.reportEmptyAction}
          onAction={() => undefined}
        />
      ) : null}

      {rows.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label={ar.calls.kpiAnalysed}
              value={analysedCalls}
              hint={ar.calls.kpiAnalysedHint}
              accent="border-t-blue-500"
            />
            <KpiCard
              label={ar.calls.kpiAvgLength}
              value={durationLabel(avgLength)}
              hint={ar.calls.kpiAvgLengthHint}
              accent="border-t-sky-500"
            />
            <KpiCard
              label={ar.calls.kpiTalkRatio}
              value={avgRatio === null ? ar.calls.notEnough : `${avgRatio}%`}
              hint={ar.calls.kpiTalkRatioHint}
              accent="border-t-emerald-500"
            />
            <KpiCard
              label={ar.calls.kpiObjections}
              value={percent(objectionsAnswered, objectionsTotal)}
              hint={fillTemplate(ar.calls.kpiObjectionsHint, {
                answered: String(objectionsAnswered),
                total: String(objectionsTotal),
              })}
              accent="border-t-amber-500"
            />
          </div>

          <div className="crm-card overflow-x-auto rounded-xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">{ar.calls.tableRep}</th>
                  <th className="px-3 py-2 font-semibold">{ar.calls.colAnalysed}</th>
                  <th className="px-3 py-2 font-semibold">{ar.calls.colAvgLength}</th>
                  <th className="px-3 py-2 font-semibold">{ar.calls.colTalkRatio}</th>
                  <th className="px-3 py-2 font-semibold">{ar.calls.colQuestions}</th>
                  <th className="px-3 py-2 font-semibold">{ar.calls.colObjections}</th>
                  <th className="px-3 py-2 font-semibold">{ar.calls.colWon}</th>
                  <th className="px-3 py-2 font-semibold">{ar.calls.colIntent}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const total = Number(row.objections_total);
                  const answered = Number(row.objections_answered);
                  const called = Number(row.leads_called);
                  const won = Number(row.leads_won);
                  return (
                    <tr key={row.rep_id} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className="px-3 py-2 font-medium text-slate-800">
                        {row.rep_name || '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{row.calls_analysed}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {durationLabel(row.avg_duration_seconds)}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {row.avg_talk_ratio === null
                          ? ar.calls.notEnough
                          : `${Math.round(Number(row.avg_talk_ratio) * 100)}%`}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {row.avg_questions === null ? '—' : Number(row.avg_questions)}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {total === 0 ? '—' : `${answered}/${total} (${percent(answered, total)})`}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {called === 0 ? '—' : `${won}/${called}`}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {row.avg_intent_score === null ? '—' : Number(row.avg_intent_score)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="crm-card rounded-xl p-4 space-y-1">
            <p className="text-[11px] font-semibold text-slate-500">{ar.calls.reportNotesTitle}</p>
            <p className="text-xs leading-relaxed text-slate-600">{ar.calls.reportNotesBody}</p>
            <p className="text-[11px] text-slate-400">
              {fillTemplate(ar.calls.reportLeadsLine, {
                won: String(leadsWon),
                called: String(leadsCalled),
              })}
            </p>
          </div>
        </>
      ) : null}
    </section>
  );
}
