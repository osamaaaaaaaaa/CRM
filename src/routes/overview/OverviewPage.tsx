import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { t } from '../../i18n';
import { formatCairoDate, formatMoneyEGP, formatPercent, isOverdue } from '../../lib/format';
import { formatActivityKind } from '../../lib/options';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useTenantModules } from '../../features/modules/api';
import { useLeadsQuery } from '../../features/leads/queries';
import {
  useDashboardDealTotalsQuery,
  useDashboardSnapshotQuery,
  useLeadStatusCountsQuery,
  useOverdueActivitiesCountQuery,
  useReportDailyQuery,
} from '../../features/overview/queries';
import { todayInCairo } from '../../features/invoices/status';
import { useDealsQuery, useStagesQuery } from '../../features/deals/queries';
import { useActivitiesQuery } from '../../features/activities/queries';
import { useUpdateActivityMutation } from '../../features/activities/mutations';
import { getStageDotClass, LeadStatusBadge, PriorityBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { CheckIcon, PlusIcon, ReportsIcon } from '../../components/ui/Icons';
import {
  AnimatedCurrency,
  AnimatedNumber,
  DonutChart,
  Sparkline,
} from '../../components/ui/Motion';
import { useToast } from '../../components/ui/useToast';
import { fillTemplate } from '../../lib/template';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

export function OverviewPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  // Only the modules the tenant has are asked for. A disabled module fires no query here,
  // and the blocks that would have drawn its numbers are not rendered at all.
  const { isEnabled } = useTenantModules();
  const dealsOn = isEnabled('deals');
  const leadsOn = isEnabled('leads');
  const reportsOn = isEnabled('reports');
  const leadsQuery = useLeadsQuery({ enabled: leadsOn });
  const stagesQuery = useStagesQuery({ enabled: dealsOn });
  const dealsQuery = useDealsQuery({ enabled: dealsOn });
  const activitiesQuery = useActivitiesQuery();
  const today = todayInCairo();
  const trendFrom = (() => {
    const start = new Date(`${today}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - 27);
    return start.toISOString().slice(0, 10);
  })();
  const snapshotQuery = useDashboardSnapshotQuery(today);
  const leadCountsQuery = useLeadStatusCountsQuery();
  const dealTotalsQuery = useDashboardDealTotalsQuery();
  const dailyQuery = useReportDailyQuery(trendFrom, today);
  // One timestamp for the mount: a fresh `toISOString()` each render would make a new query
  // key every time and refetch forever.
  const nowIso = useMemo(() => new Date().toISOString(), []);
  const overdueQuery = useOverdueActivitiesCountQuery(nowIso, true);
  const updateActivity = useUpdateActivityMutation();

  if (
    leadsQuery.isLoading ||
    stagesQuery.isLoading ||
    dealsQuery.isLoading ||
    activitiesQuery.isLoading ||
    snapshotQuery.isLoading ||
    leadCountsQuery.isLoading ||
    dealTotalsQuery.isLoading ||
    dailyQuery.isLoading
  ) {
    return <LoadingState />;
  }

  const firstError =
    leadsQuery.error ??
    stagesQuery.error ??
    dealsQuery.error ??
    activitiesQuery.error ??
    snapshotQuery.error ??
    leadCountsQuery.error ??
    dealTotalsQuery.error ??
    dailyQuery.error ??
    overdueQuery.error;
  if (firstError) {
    if (isPermissionError(firstError)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(firstError)}
        onRetry={() => {
          void leadsQuery.refetch();
          void stagesQuery.refetch();
          void dealsQuery.refetch();
          void activitiesQuery.refetch();
          void snapshotQuery.refetch();
          void leadCountsQuery.refetch();
          void dealTotalsQuery.refetch();
          void dailyQuery.refetch();
          void overdueQuery.refetch();
        }}
      />
    );
  }

  const leads = leadsQuery.data ?? [];
  const stages = stagesQuery.data ?? [];
  const deals = dealsQuery.data ?? [];
  const activities = activitiesQuery.data ?? [];

  /**
   * Every figure on this screen is the database's: the tiles from `dashboard_snapshot`, the
   * funnel from `lead_status_counts`, the stage chart and the two deal counters from
   * `dashboard_deal_totals`, and the sparklines from `report_daily`. The lists at the bottom
   * are the only rows loaded here, and they are bounded previews of five.
   */
  const snapshot = snapshotQuery.data;
  const leadCounts = leadCountsQuery.data;
  const dealTotals = dealTotalsQuery.data;

  const openMinor = snapshot?.openValueMinor ?? 0;
  const weightedMinor = snapshot?.weightedMinor ?? 0;
  const wonMinor = snapshot?.wonValueMinor ?? 0;
  const openDealsCount = dealTotals?.openCount ?? 0;
  const wonDealsCount = dealTotals?.wonCount ?? 0;

  const pendingActivities = activities.filter((a) => !a.completed_at);
  const overdueCount = overdueQuery.data ?? 0;

  const stageById = new Map(stages.map((s) => [s.id, s]));

  const stageRows = (dealTotals?.stages ?? [])
    .map((row) => ({
      stage: stageById.get(row.stageId),
      count: row.count,
      totalMinor: row.totalMinor,
    }))
    .filter((row): row is { stage: (typeof stages)[number]; count: number; totalMinor: number } =>
      Boolean(row.stage)
    )
    .sort((a, b) => a.stage.position - b.stage.position);
  const maxStageMinor = Math.max(...stageRows.map((r) => r.totalMinor), 1);

  /** Four weekly points, grouped from the database's own daily totals. */
  const dashboardTrend = (() => {
    const buckets = [0, 1, 2, 3].map(() => ({
      openValue: 0,
      weightedValue: 0,
      wonValue: 0,
      completedTasks: 0,
    }));
    (dailyQuery.data ?? []).forEach((row, index) => {
      const bucket = buckets[Math.min(3, Math.floor(index / 7))];
      if (!bucket) return;
      bucket.openValue += row.openValueMinor;
      bucket.weightedValue += row.weightedMinor;
      bucket.wonValue += row.wonValueMinor;
      bucket.completedTasks += row.tasksCompleted;
    });
    return {
      openValue: buckets.map((b) => b.openValue),
      weightedValue: buckets.map((b) => b.weightedValue),
      wonValue: buckets.map((b) => b.wonValue),
      completedTasks: buckets.map((b) => b.completedTasks),
    };
  })();

  const donutSegments = [
    {
      key: 'new',
      label: t.leads.statuses.new,
      count: leadCounts?.new ?? 0,
      colorHex: '#0EA5E9',
    },
    {
      key: 'contacted',
      label: t.leads.statuses.contacted,
      count: leadCounts?.contacted ?? 0,
      colorHex: '#F59E0B',
    },
    {
      key: 'qualified',
      label: t.leads.statuses.qualified,
      count: leadCounts?.qualified ?? 0,
      colorHex: '#155DFC',
    },
    {
      key: 'won',
      label: t.leads.statuses.won,
      count: leadCounts?.won ?? 0,
      colorHex: '#10B981',
    },
    {
      key: 'lost',
      label: t.leads.statuses.lost,
      count: leadCounts?.lost ?? 0,
      colorHex: '#F43F5E',
    },
  ];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{t.overview.title}</h2>
          <p className="text-xs text-slate-500">{t.overview.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reportsOn ? (
            <Button variant="secondary" size="sm" onClick={() => navigate('/reports')}>
              <ReportsIcon />
              {t.overview.openReports}
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => navigate('/activities/new')}>
            <PlusIcon />
            {t.overview.quickAddActivity}
          </Button>
        </div>
      </div>

      {/* Staggered Animated KPI Cards */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${dealsOn ? 'xl:grid-cols-4' : 'xl:grid-cols-2'}`}
      >
        {dealsOn ? (
          <div className="crm-card crm-card-hover animate-card-rise stagger-1 overflow-hidden rounded-xl border-t-3 border-t-blue-600 p-5 flex flex-col justify-between gap-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
                {t.overview.kpiOpenPipeline}
              </p>
              <span className="shrink-0 rounded-full bg-blue-50 border border-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums">
                {openDealsCount} {t.overview.kpiDealsCount}
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 truncate">
              <AnimatedCurrency amountMinor={openMinor} />
            </p>
            <div className="space-y-1">
              <Sparkline
                points={dashboardTrend.openValue}
                stroke="#155DFC"
                fill="rgba(21, 93, 252, 0.12)"
                emptyLabel={t.overview.trendNeedsData}
              />
              <p className="text-[10px] text-slate-400">{t.overview.trendOpenWeekly}</p>
            </div>
          </div>
        ) : null}

        {dealsOn ? (
          <div className="crm-card crm-card-hover animate-card-rise stagger-2 overflow-hidden rounded-xl border-t-3 border-t-slate-500 p-5 flex flex-col justify-between gap-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
                {t.overview.kpiWeightedForecast}
              </p>
              <span className="shrink-0 rounded-full bg-slate-50 border border-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                {fillTemplate(t.overview.kpiWeightedShare, {
                  percent: formatPercent(openMinor > 0 ? (weightedMinor / openMinor) * 100 : 0),
                })}
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 truncate">
              <AnimatedCurrency amountMinor={weightedMinor} />
            </p>
            <div className="space-y-1">
              <Sparkline
                points={dashboardTrend.weightedValue}
                stroke="#64748B"
                fill="rgba(100, 116, 139, 0.12)"
                emptyLabel={t.overview.trendNeedsData}
              />
              <p className="text-[10px] text-slate-400">{t.overview.trendOpenWeekly}</p>
            </div>
          </div>
        ) : null}

        {dealsOn ? (
          <div className="crm-card crm-card-hover animate-card-rise stagger-3 overflow-hidden rounded-xl border-t-3 border-t-emerald-500 p-5 flex flex-col justify-between gap-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
                {t.overview.kpiWonRevenue}
              </p>
              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                {wonDealsCount} {t.overview.kpiWonCount}
              </span>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-emerald-600 truncate">
              <AnimatedCurrency amountMinor={wonMinor} />
            </p>
            <div className="space-y-1">
              <Sparkline
                points={dashboardTrend.wonValue}
                stroke="#10B981"
                fill="rgba(16, 185, 129, 0.12)"
                emptyLabel={t.overview.trendNeedsData}
              />
              <p className="text-[10px] text-slate-400">{t.overview.trendWonWeekly}</p>
            </div>
          </div>
        ) : null}

        <div className="crm-card crm-card-hover animate-card-rise stagger-4 overflow-hidden rounded-xl border-t-3 border-t-amber-500 p-5 flex flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
              {t.overview.kpiActiveTasks}
            </p>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                overdueCount > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-slate-100 border-slate-200 text-slate-600'
              }`}
            >
              {overdueCount} {t.overview.kpiOverdueCount}
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900">
            <AnimatedNumber value={snapshot?.openTasks ?? 0} />
          </p>
          <div className="space-y-1">
            <Sparkline
              points={dashboardTrend.completedTasks}
              stroke="#F59E0B"
              fill="rgba(245, 158, 11, 0.12)"
              emptyLabel={t.overview.trendNeedsData}
            />
            <p className="text-[10px] text-slate-400">{t.overview.trendTasksWeekly}</p>
          </div>
        </div>
      </div>

      {/* Interactive Analytics Row */}
      <div className={`grid grid-cols-1 gap-5 ${dealsOn && leadsOn ? 'lg:grid-cols-2' : ''}`}>
        {/* Pipeline Stage Animated Bars */}
        {dealsOn ? (
          <div className="crm-card animate-card-rise stagger-2 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t.overview.chartPipelineTitle}
                </h3>
                <p className="text-xs text-slate-500">{t.overview.chartPipelineSubtitle}</p>
              </div>
              <Link
                to="/deals"
                className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
              >
                {t.overview.viewAllDeals}
              </Link>
            </div>

            <div className="space-y-3.5 pt-1">
              {stageRows.map(({ stage, count, totalMinor }) => {
                const widthPct =
                  totalMinor > 0 ? Math.max(Math.round((totalMinor / maxStageMinor) * 100), 6) : 3;
                return (
                  <div key={stage.id} className="space-y-1.5 group">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-semibold text-slate-700 group-hover:text-blue-700 transition-colors">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${getStageDotClass(stage.color)}`}
                        />
                        {stage.name}
                        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 tabular-nums">
                          {count}
                        </span>
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoneyEGP(totalMinor)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`animate-bar-grow h-full rounded-full ${getStageDotClass(
                          stage.color
                        )}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Interactive Leads Donut Chart */}
        {leadsOn ? (
          <div className="crm-card animate-card-rise stagger-3 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{t.overview.chartLeadsTitle}</h3>
                <p className="text-xs text-slate-500">{t.overview.chartLeadsSubtitle}</p>
              </div>
              <Link
                to="/leads"
                className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
              >
                {t.overview.viewAllLeads}
              </Link>
            </div>

            <div className="pt-2">
              <DonutChart segments={donutSegments} totalLabel={t.leads.totalLabel} />
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom 3-panel Operational Row */}
      <div
        className={`grid grid-cols-1 gap-5 ${
          dealsOn && leadsOn ? 'lg:grid-cols-3' : dealsOn || leadsOn ? 'lg:grid-cols-2' : ''
        }`}
      >
        {/* Pending Follow-ups */}
        <div className="crm-card animate-card-rise stagger-4 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">{t.overview.upcomingTasksTitle}</h3>
            <Link to="/activities" className="text-xs font-semibold text-blue-600 hover:underline">
              {t.overview.viewAllActivities}
            </Link>
          </div>

          {pendingActivities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">{t.overview.noPendingTasks}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingActivities.slice(0, 5).map((act) => {
                const overdue = isOverdue(act.due_at, act.completed_at);
                return (
                  <div
                    key={act.id}
                    className="flex flex-wrap items-start justify-between gap-2.5 py-2.5 transition-colors hover:bg-slate-50/70 rounded-md px-1.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        aria-label={t.activities.toggleCompleteAria}
                        onClick={() => {
                          updateActivity.mutate({
                            id: act.id,
                            patch: { completed_at: new Date().toISOString() },
                          });
                          notify(t.common.toastTaskCompleted);
                        }}
                        className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white transition-all hover:border-emerald-500 hover:bg-emerald-50 active:scale-90 cursor-pointer"
                      >
                        <CheckIcon className="h-3 w-3 opacity-0 hover:opacity-100 text-emerald-600" />
                      </button>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">
                          {act.subject}
                        </p>
                        <p
                          className={`text-[11px] ${
                            overdue ? 'text-rose-600 font-medium' : 'text-slate-400'
                          }`}
                        >
                          {act.due_at ? formatCairoDate(act.due_at) : formatActivityKind(act.kind)}
                        </p>
                      </div>
                    </div>
                    <PriorityBadge priority={act.priority} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Deals */}
        {dealsOn ? (
          <div className="crm-card animate-card-rise stagger-5 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t.overview.recentDealsTitle}</h3>
              <Link to="/deals" className="text-xs font-semibold text-blue-600 hover:underline">
                {t.overview.viewAllDeals}
              </Link>
            </div>

            {deals.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">{t.deals.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {deals.slice(0, 5).map((deal) => {
                  const st = stageById.get(deal.stage_id);
                  return (
                    <Link
                      key={deal.id}
                      to={`/deals/${deal.id}`}
                      className="flex items-center justify-between gap-2 py-2.5 px-2 rounded-md transition-all hover:bg-blue-50/50 group"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 group-hover:text-blue-700 truncate">
                          {deal.title}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">{st?.name ?? '—'}</p>
                      </div>
                      <span className="text-xs font-bold text-blue-600 tabular-nums whitespace-nowrap">
                        {formatMoneyEGP(deal.amount_minor)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* Recent Leads */}
        {leadsOn ? (
          <div className="crm-card animate-card-rise stagger-6 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t.overview.recentLeadsTitle}</h3>
              <Link to="/leads" className="text-xs font-semibold text-blue-600 hover:underline">
                {t.overview.viewAllLeads}
              </Link>
            </div>

            {leads.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">{t.leads.empty}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {leads.slice(0, 5).map((lead) => (
                  <Link
                    key={lead.id}
                    to={`/leads/${lead.id}`}
                    className="flex items-center justify-between gap-2 py-2.5 px-2 rounded-md transition-all hover:bg-blue-50/50 group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 group-hover:text-blue-700 truncate">
                        {lead.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate" dir="ltr">
                        {lead.phone ?? lead.company_name ?? '—'}
                      </p>
                    </div>
                    <LeadStatusBadge status={lead.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
