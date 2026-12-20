import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { countPhrase } from '../../lib/plural';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useNow } from '../../features/reminders/useNow';
import { todayInCairo } from '../../features/invoices/status';
import { lastDayKey, monthKeyOf, monthLabel, shiftMonthKey } from '../../features/forecast/month';
import { useTeamQuery } from '../../features/team/queries';
import { useTeamPerformanceQuery } from '../../features/performance/queries';
import {
  activityLeader,
  bestPerformer,
  idleMembers,
  rankTeam,
  toTeamRows,
} from '../../features/performance/ranking';
import {
  lastActivityText,
  matrixToCsvBlob,
  matrixToWorkbookBlob,
  reportFileName,
  reportMatrix,
} from '../../features/performance/report';
import type { RankedMember } from '../../features/performance/types';
import { downloadBlob } from '../../features/accounting/files';
import { RoleBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ArrowBackIcon } from '../../components/ui/Icons';
import { useToast } from '../../components/ui/useToast';
import { DataTable, type Column } from '../../components/ui/table/DataTable';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

type PeriodPreset = 'month' | 'quarter' | 'half';

const PERIOD_MONTHS: Record<PeriodPreset, number> = { month: 1, quarter: 3, half: 6 };

export function TeamPerformanceReportPage() {
  const now = useNow(60_000);
  const { notify } = useToast();
  const [monthKey, setMonthKey] = useState(() => monthKeyOf(now));
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);

  const fromKey = `${shiftMonthKey(monthKey, -(PERIOD_MONTHS[preset] - 1))}-01`;
  const toKey = lastDayKey(monthKey);

  const performanceQuery = useTeamPerformanceQuery(fromKey, toKey, todayInCairo(now));
  const teamQuery = useTeamQuery();

  const rows = useMemo(
    () => toTeamRows(performanceQuery.data, teamQuery.data, now, ar.performance.unnamed),
    [performanceQuery.data, teamQuery.data, now]
  );
  const ranked = useMemo(() => rankTeam(rows), [rows]);
  const best = useMemo(() => bestPerformer(rows), [rows]);
  const mostActive = useMemo(() => activityLeader(rows), [rows]);
  const idle = useMemo(() => idleMembers(rows), [rows]);
  const matrix = useMemo(() => reportMatrix(ranked, now), [ranked, now]);

  if (performanceQuery.isLoading || teamQuery.isLoading) return <LoadingState />;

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

  const topLine =
    best === null && mostActive === null
      ? ar.performance.report.topNone
      : best === null && mostActive !== null
        ? fillTemplate(ar.performance.report.topActive, {
            name: mostActive.name,
            when: lastActivityText(mostActive, now),
          })
        : best === null
          ? ar.performance.report.topNone
          : best.achievedPct === null
            ? fillTemplate(ar.performance.report.topLineNoTarget, {
                name: best.name,
                deals: countPhrase(best.dealsWon, ar.performance.plural.deals),
                value: formatMoneyEGP(best.wonMinor),
              })
            : fillTemplate(ar.performance.report.topLine, {
                name: best.name,
                percent: best.achievedPct,
                deals: countPhrase(best.dealsWon, ar.performance.plural.deals),
                value: formatMoneyEGP(best.wonMinor),
              });
  const idleLine =
    idle.length === 0
      ? ar.performance.report.idleNone
      : fillTemplate(ar.performance.report.idleLine, {
          names: idle.map((member) => member.name).join(ar.common.listSeparator),
        });

  async function exportFile(kind: 'csv' | 'xlsx') {
    setExporting(kind);
    try {
      if (kind === 'csv') {
        downloadBlob(matrixToCsvBlob(matrix), reportFileName(fromKey, toKey, 'csv'));
      } else {
        const blob = await matrixToWorkbookBlob(matrix);
        downloadBlob(blob, reportFileName(fromKey, toKey, 'xlsx'));
      }
      notify(ar.performance.report.exported);
    } catch {
      notify(ar.performance.report.exportFailed);
    } finally {
      setExporting(null);
    }
  }

  const columns: Array<Column<RankedMember>> = [
    {
      key: 'member',
      header: ar.performance.report.columns.name,
      cell: (row) => (
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold tabular-nums ${
              row.rank === 1
                ? 'border-amber-200 bg-amber-50 text-amber-700'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            {row.rank}
          </span>
          <span className="min-w-0">
            <Link
              to={`/team/performance/${row.userId}`}
              className="block truncate text-xs font-semibold text-slate-800 hover:text-blue-600"
            >
              {row.name}
            </Link>
            {row.role ? (
              <span className="mt-1 inline-block">
                <RoleBadge role={row.role} />
              </span>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      key: 'leads',
      header: ar.performance.report.columns.leadsOwned,
      cell: (row) => (
        <div className="tabular-nums">
          <p className="text-xs font-semibold text-slate-800">{row.leadsOwned}</p>
          <p className="text-[11px] text-slate-400">
            {fillTemplate(ar.performance.statLeadsHintRange, { count: row.leadsTouched })}
          </p>
        </div>
      ),
    },
    {
      key: 'followups',
      header: ar.performance.report.columns.followupsDue,
      cell: (row) => (
        <div className="tabular-nums">
          <p className="text-xs font-semibold text-slate-800">{row.followupsDue}</p>
          <p
            className={`text-[11px] ${row.followupsOverdue > 0 ? 'font-semibold text-rose-600' : 'text-slate-400'}`}
          >
            {row.followupsOverdue > 0
              ? fillTemplate(ar.performance.statFollowupsHint, { count: row.followupsOverdue })
              : ar.performance.statFollowupsNone}
          </p>
        </div>
      ),
    },
    {
      key: 'deals',
      header: ar.performance.report.columns.dealsOpen,
      cell: (row) => (
        <div className="tabular-nums">
          <p className="text-xs font-semibold text-slate-800">{row.dealsOpen}</p>
          <p className="text-[11px] text-slate-400">
            {fillTemplate(ar.performance.statDealsHint, { count: row.dealsWon })}
          </p>
        </div>
      ),
    },
    {
      key: 'winRate',
      header: ar.performance.report.columns.winRate,
      hideBelow: 'sm',
      cell: (row) => (
        <span className="text-xs font-semibold text-slate-800 tabular-nums">
          {row.winRatePct === null ? '—' : `${row.winRatePct}%`}
        </span>
      ),
    },
    {
      key: 'target',
      header: ar.performance.report.columns.achieved,
      hideBelow: 'sm',
      cell: (row) => (
        <div className="min-w-28 tabular-nums">
          <p className="text-xs font-semibold text-slate-800">
            {row.achievedPct === null ? ar.performance.achievedNone : `${row.achievedPct}%`}
          </p>
          <p className="text-[11px] text-slate-400">
            {row.targetMinor > 0 ? formatMoneyEGP(row.targetMinor) : ar.performance.targetNone}
          </p>
        </div>
      ),
    },
    {
      key: 'won',
      header: ar.performance.report.columns.won,
      hideBelow: 'md',
      cell: (row) => (
        <span className="text-xs font-semibold text-slate-800 tabular-nums">
          {formatMoneyEGP(row.wonMinor)}
        </span>
      ),
    },
    {
      key: 'last',
      header: ar.performance.report.columns.lastActivity,
      hideBelow: 'md',
      cell: (row) => (
        <span className="text-[11px] text-slate-500">{lastActivityText(row, now)}</span>
      ),
    },
  ];

  function renderCard(row: RankedMember) {
    return (
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold tabular-nums ${
                row.rank === 1
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {row.rank}
            </span>
            <Link
              to={`/team/performance/${row.userId}`}
              className="truncate text-xs font-semibold text-slate-800"
            >
              {row.name}
            </Link>
          </div>
          {row.role ? <RoleBadge role={row.role} /> : null}
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
          <p className="text-slate-500">
            {ar.performance.statLeads}{' '}
            <span className="font-semibold text-slate-800 tabular-nums">{row.leadsOwned}</span>
          </p>
          <p className="text-slate-500">
            {ar.performance.statFollowups}{' '}
            <span className="font-semibold text-slate-800 tabular-nums">{row.followupsDue}</span>
            {row.followupsOverdue > 0 ? (
              <span className="font-semibold text-rose-600 tabular-nums">
                {' · '}
                {row.followupsOverdue}
              </span>
            ) : null}
          </p>
          <p className="text-slate-500">
            {ar.performance.statDeals}{' '}
            <span className="font-semibold text-slate-800 tabular-nums">{row.dealsOpen}</span>
          </p>
          <p className="text-slate-500">
            {ar.performance.report.columns.won}{' '}
            <span className="font-semibold text-slate-800 tabular-nums">
              {formatMoneyEGP(row.wonMinor)}
            </span>
          </p>
          <p className="text-slate-500">
            {ar.performance.targetLabel}{' '}
            <span className="font-semibold text-slate-800 tabular-nums">
              {row.achievedPct === null ? ar.performance.targetNone : `${row.achievedPct}%`}
            </span>
          </p>
          <p className="text-slate-500">
            {ar.performance.report.columns.lastActivity}{' '}
            <span className="font-semibold text-slate-800">{lastActivityText(row, now)}</span>
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to="/team/performance"
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
          >
            <ArrowBackIcon />
            {ar.performance.report.back}
          </Link>
          <h1 className="text-lg font-bold text-slate-900">{ar.performance.report.title}</h1>
          <p className="text-xs text-slate-500">{ar.performance.report.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            aria-label={ar.performance.monthPrev}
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
            aria-label={ar.performance.monthNext}
            onClick={() => setMonthKey((key) => shiftMonthKey(key, 1))}
          >
            <span className="rtl:-scale-x-100">‹</span>
          </Button>
          {monthKey !== monthKeyOf(now) ? (
            <Button variant="ghost" size="sm" onClick={() => setMonthKey(monthKeyOf(now))}>
              {ar.performance.monthNow}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['month', 'quarter', 'half'] as const).map((key) => {
            const active = preset === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setPreset(key)}
                className={`h-9 cursor-pointer rounded-md border px-3 text-xs font-semibold transition-all active:scale-95 ${
                  active
                    ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {ar.performance.report.periods[key]}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={exporting !== null || ranked.length === 0}
            onClick={() => void exportFile('csv')}
          >
            {ar.performance.report.exportCsv}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={exporting !== null || ranked.length === 0}
            onClick={() => void exportFile('xlsx')}
          >
            {ar.performance.report.exportXlsx}
          </Button>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 tabular-nums">
        {fillTemplate(ar.performance.report.periodLabel, {
          from: formatCairoDate(fromKey),
          to: formatCairoDate(toKey),
        })}
      </p>

      <div className="crm-card space-y-2 rounded-xl border-t-3 border-t-blue-500 p-5">
        <p className="text-sm leading-relaxed font-semibold text-slate-900">{topLine}</p>
        <p className="text-xs leading-relaxed text-slate-500">{idleLine}</p>
      </div>

      {ranked.length === 0 ? (
        <EmptyState message={ar.performance.report.empty} />
      ) : (
        <DataTable
          columns={columns}
          rows={ranked}
          total={ranked.length}
          isLoading={false}
          emptyMessage={ar.performance.report.empty}
          rowKey={(row) => row.userId}
          sort=""
          dir="asc"
          onSort={() => {}}
          renderCard={renderCard}
        />
      )}

      <p className="text-[11px] leading-relaxed text-slate-400">{ar.performance.report.basis}</p>
    </section>
  );
}
