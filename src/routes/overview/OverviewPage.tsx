import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { formatCairoDate, formatMoneyEGP, isOverdue } from '../../lib/format';
import { formatActivityKind } from '../../lib/options';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useTenantModules } from '../../features/modules/api';
import { useLeadsQuery } from '../../features/leads/queries';
import { useReportRowsQuery } from '../../features/reports/queries';
import { buildDashboardTrend } from '../../features/reports/aggregate';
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
  const reportRowsQuery = useReportRowsQuery({ enabled: dealsOn || leadsOn });
  const updateActivity = useUpdateActivityMutation();

  if (
    leadsQuery.isLoading ||
    stagesQuery.isLoading ||
    dealsQuery.isLoading ||
    activitiesQuery.isLoading ||
    reportRowsQuery.isLoading
  ) {
    return <LoadingState />;
  }

  const firstError =
    leadsQuery.error ??
    stagesQuery.error ??
    dealsQuery.error ??
    activitiesQuery.error ??
    reportRowsQuery.error;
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
          void reportRowsQuery.refetch();
        }}
      />
    );
  }

  const leads = leadsQuery.data ?? [];
  const stages = stagesQuery.data ?? [];
  const deals = dealsQuery.data ?? [];
  const activities = activitiesQuery.data ?? [];
  // The KPI numbers and the stage chart read every row in the tenant, not the
  // newest page the list screens load, so the dashboard agrees with the reports.
  const allLeads = reportRowsQuery.data?.leads ?? [];
  const allDeals = reportRowsQuery.data?.deals ?? [];
  const dashboardTrend = buildDashboardTrend({
    deals: allDeals,
    stages,
    activities,
    now: new Date(),
  });

  const stageById = new Map(stages.map((s) => [s.id, s]));

  let openMinor = 0;
  let weightedMinor = 0;
  let wonMinor = 0;
  let openDealsCount = 0;
  let wonDealsCount = 0;

  for (const deal of allDeals) {
    const stage = stageById.get(deal.stage_id);
    if (stage?.is_won) {
      wonMinor += deal.amount_minor;
      wonDealsCount += 1;
    } else if (!stage?.is_lost) {
      openMinor += deal.amount_minor;
      weightedMinor += Math.round((deal.amount_minor * (stage?.probability ?? 0)) / 100);
      openDealsCount += 1;
    }
  }

  const pendingActivities = activities.filter((a) => !a.completed_at);
  const overdueCount = pendingActivities.filter((a) => isOverdue(a.due_at, a.completed_at)).length;

  const stageRows = stages.map((stage) => {
    const stageDeals = allDeals.filter((d) => d.stage_id === stage.id);
    const totalMinor = stageDeals.reduce((acc, d) => acc + d.amount_minor, 0);
    return {
      stage,
      count: stageDeals.length,
      totalMinor,
    };
  });
  const maxStageMinor = Math.max(...stageRows.map((r) => r.totalMinor), 1);

  const donutSegments = [
    {
      key: 'new',
      label: ar.leads.statuses.new,
      count: allLeads.filter((l) => l.status === 'new').length,
      colorHex: '#0EA5E9',
    },
    {
      key: 'contacted',
      label: ar.leads.statuses.contacted,
      count: allLeads.filter((l) => l.status === 'contacted').length,
      colorHex: '#F59E0B',
    },
    {
      key: 'qualified',
      label: ar.leads.statuses.qualified,
      count: allLeads.filter((l) => l.status === 'qualified').length,
      colorHex: '#155DFC',
    },
    {
      key: 'won',
      label: ar.leads.statuses.won,
      count: allLeads.filter((l) => l.status === 'won').length,
      colorHex: '#10B981',
    },
    {
      key: 'lost',
      label: ar.leads.statuses.lost,
      count: allLeads.filter((l) => l.status === 'lost').length,
      colorHex: '#F43F5E',
    },
  ];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.overview.title}</h2>
          <p className="text-xs text-slate-500">{ar.overview.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reportsOn ? (
            <Button variant="secondary" size="sm" onClick={() => navigate('/reports')}>
              <ReportsIcon />
              {ar.overview.openReports}
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => navigate('/activities/new')}>
            <PlusIcon />
            {ar.overview.quickAddActivity}
          </Button>
        </div>
      </div>

      {/* Staggered Animated KPI Cards */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${dealsOn ? 'xl:grid-cols-4' : 'xl:grid-cols-2'}`}
      >
        {dealsOn ? (
          <div className="crm-card crm-card-hover animate-card-rise stagger-1 overflow-hidden rounded-xl border-t-3 border-t-blue-600 p-5 flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
                {ar.overview.kpiOpenPipeline}
              </p>
              <span className="shrink-0 rounded-full bg-blue-50 border border-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums">
                {openDealsCount} {ar.overview.kpiDealsCount}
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
                emptyLabel={ar.overview.trendNeedsData}
              />
              <p className="text-[10px] text-slate-400">{ar.overview.trendOpenWeekly}</p>
            </div>
          </div>
        ) : null}

        {dealsOn ? (
          <div className="crm-card crm-card-hover animate-card-rise stagger-2 overflow-hidden rounded-xl border-t-3 border-t-slate-500 p-5 flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
                {ar.overview.kpiWeightedForecast}
              </p>
              <span className="shrink-0 rounded-full bg-slate-50 border border-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                {ar.overview.kpiLeadsCount}: {leads.length}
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
                emptyLabel={ar.overview.trendNeedsData}
              />
              <p className="text-[10px] text-slate-400">{ar.overview.trendOpenWeekly}</p>
            </div>
          </div>
        ) : null}

        {dealsOn ? (
          <div className="crm-card crm-card-hover animate-card-rise stagger-3 overflow-hidden rounded-xl border-t-3 border-t-emerald-500 p-5 flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
                {ar.overview.kpiWonRevenue}
              </p>
              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                {wonDealsCount} {ar.overview.kpiWonCount}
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
                emptyLabel={ar.overview.trendNeedsData}
              />
              <p className="text-[10px] text-slate-400">{ar.overview.trendWonWeekly}</p>
            </div>
          </div>
        ) : null}

        <div className="crm-card crm-card-hover animate-card-rise stagger-4 overflow-hidden rounded-xl border-t-3 border-t-amber-500 p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 text-xs font-semibold leading-snug text-slate-500">
              {ar.overview.kpiActiveTasks}
            </p>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                overdueCount > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-slate-100 border-slate-200 text-slate-600'
              }`}
            >
              {overdueCount} {ar.overview.kpiOverdueCount}
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900">
            <AnimatedNumber value={pendingActivities.length} />
          </p>
          <div className="space-y-1">
            <Sparkline
              points={dashboardTrend.completedTasks}
              stroke="#F59E0B"
              fill="rgba(245, 158, 11, 0.12)"
              emptyLabel={ar.overview.trendNeedsData}
            />
            <p className="text-[10px] text-slate-400">{ar.overview.trendTasksWeekly}</p>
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
                  {ar.overview.chartPipelineTitle}
                </h3>
                <p className="text-xs text-slate-500">{ar.overview.chartPipelineSubtitle}</p>
              </div>
              <Link
                to="/deals"
                className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
              >
                {ar.overview.viewAllDeals}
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
                <h3 className="text-sm font-bold text-slate-900">{ar.overview.chartLeadsTitle}</h3>
                <p className="text-xs text-slate-500">{ar.overview.chartLeadsSubtitle}</p>
              </div>
              <Link
                to="/leads"
                className="text-xs font-semibold text-blue-600 hover:text-blue-500 hover:underline"
              >
                {ar.overview.viewAllLeads}
              </Link>
            </div>

            <div className="pt-2">
              <DonutChart segments={donutSegments} totalLabel={ar.leads.totalLabel} />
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
            <h3 className="text-sm font-bold text-slate-900">{ar.overview.upcomingTasksTitle}</h3>
            <Link to="/activities" className="text-xs font-semibold text-blue-600 hover:underline">
              {ar.overview.viewAllActivities}
            </Link>
          </div>

          {pendingActivities.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">{ar.overview.noPendingTasks}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingActivities.slice(0, 5).map((act) => {
                const overdue = isOverdue(act.due_at, act.completed_at);
                return (
                  <div
                    key={act.id}
                    className="flex items-start justify-between gap-2.5 py-2.5 transition-colors hover:bg-slate-50/70 rounded-md px-1.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        aria-label={ar.activities.toggleCompleteAria}
                        onClick={() => {
                          updateActivity.mutate({
                            id: act.id,
                            patch: { completed_at: new Date().toISOString() },
                          });
                          notify(ar.common.toastTaskCompleted);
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
              <h3 className="text-sm font-bold text-slate-900">{ar.overview.recentDealsTitle}</h3>
              <Link to="/deals" className="text-xs font-semibold text-blue-600 hover:underline">
                {ar.overview.viewAllDeals}
              </Link>
            </div>

            {deals.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">{ar.deals.empty}</p>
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
              <h3 className="text-sm font-bold text-slate-900">{ar.overview.recentLeadsTitle}</h3>
              <Link to="/leads" className="text-xs font-semibold text-blue-600 hover:underline">
                {ar.overview.viewAllLeads}
              </Link>
            </div>

            {leads.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">{ar.leads.empty}</p>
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
