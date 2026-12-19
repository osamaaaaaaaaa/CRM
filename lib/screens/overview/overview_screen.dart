import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/charts.dart';
import '../../ui/scope.dart';
import '../../ui/states.dart';
import '../activities/activities_screen.dart';
import '../shell.dart';
import '../deals/deal_detail_screen.dart';
import '../deals/deals_screen.dart';
import '../leads/leads_screen.dart';
import '../leads/lead_detail_screen.dart';
import '../leads/lead_form_screen.dart';

/// Everything the dashboard draws, fetched once.
class _OverviewData {
  _OverviewData({
    required this.snapshot,
    required this.leadCounts,
    required this.dealTotals,
    required this.stages,
    required this.deals,
    required this.leads,
    required this.activities,
    required this.trend,
    required this.overdue,
  });

  final DashboardSnapshot snapshot;
  final LeadStatusCounts leadCounts;
  final DealTotals dealTotals;
  final List<Stage> stages;
  final List<Deal> deals;
  final List<Lead> leads;
  final List<Activity> activities;
  final List<ReportDay> trend;
  final int overdue;
}

/// The dashboard: the same numbers the web shows, from the same functions.
///
/// Every figure is the database's own: the tiles from `dashboard_snapshot`, the funnel from
/// `lead_status_counts`, the stage bars from `dashboard_deal_totals`, and the four sparkline
/// points from `report_daily`. The three lists at the bottom are bounded previews of five.
class OverviewScreen extends StatefulWidget {
  const OverviewScreen({super.key});

  @override
  State<OverviewScreen> createState() => _OverviewScreenState();
}

class _OverviewScreenState extends State<OverviewScreen> with ScopeLoader<OverviewScreen> {
  late Future<_OverviewData> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<_OverviewData> _load() async {
    final api = AppScope.of(context).api;
    final scope = AppScope.of(context);
    final today = todayInCairo();
    final dealsOn = scope.moduleEnabled('deals');
    final leadsOn = scope.moduleEnabled('leads');
    final from = DateTime.now().toUtc().subtract(const Duration(days: 27));
    final results = await Future.wait([
      api.dashboardSnapshot(today),
      api.leadStatusCounts(),
      api.dashboardDealTotals(),
      api.stages(),
      api.deals(limit: 5),
      api.recentLeads(limit: 5),
      api.activitiesPage(const ActivitiesQuery(pageSize: 5, sort: 'due_at', dir: 'asc')),
      api.reportDaily(cairoDayKey(from), today),
      api.overdueActivitiesCount(DateTime.now().toUtc().toIso8601String()),
    ]);
    return _OverviewData(
      snapshot: results[0] as DashboardSnapshot,
      leadCounts: results[1] as LeadStatusCounts,
      dealTotals: results[2] as DealTotals,
      stages: dealsOn ? results[3] as List<Stage> : const [],
      deals: dealsOn ? results[4] as List<Deal> : const [],
      leads: leadsOn ? results[5] as List<Lead> : const [],
      activities: (results[6] as Paged<Activity>).rows,
      trend: results[7] as List<ReportDay>,
      overdue: results[8] as int,
    );
  }

  void _reload() => setState(() { _future = _load(); });

  /// Four weekly points, grouped from the database's own daily totals.
  List<int> _weekly(List<ReportDay> days, int Function(ReportDay) pick) {
    final buckets = [0, 0, 0, 0];
    for (var i = 0; i < days.length; i++) {
      final bucket = (i ~/ 7).clamp(0, 3);
      buckets[bucket] += pick(days[i]);
    }
    return buckets;
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(ArOverview.title, style: Txt.h2),
            Text(
              scope.tenant?.name ?? ArApp.subtitle,
              style: Txt.small.copyWith(fontSize: 10.5),
            ),
          ],
        ),
        actions: [
          IconButton(
            key: const Key('overview_add_lead'),
            onPressed: () => openLeadForm(context),
            icon: const Icon(Icons.add_rounded, size: 22),
            tooltip: ArOverview.quickAddLead,
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          _reload();
          await _future;
        },
        child: FutureBuilder<_OverviewData>(
          future: _future,
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
            if (snapshot.hasError) {
              return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
            }
            final data = snapshot.data!;
            return _body(context, data);
          },
        ),
      ),
    );
  }

  Widget _body(BuildContext context, _OverviewData data) {
    final scope = AppScope.of(context);
    final dealsOn = scope.moduleEnabled('deals');
    final leadsOn = scope.moduleEnabled('leads');
    final snapshot = data.snapshot;
    final stageById = {for (final stage in data.stages) stage.id: stage};
    final stageRows = data.dealTotals.stages
        .where((row) => stageById.containsKey(row.stageId))
        .toList()
      ..sort((a, b) => stageById[a.stageId]!.position.compareTo(stageById[b.stageId]!.position));
    final maxStage = stageRows.isEmpty
        ? 1
        : stageRows.map((row) => row.totalMinor).reduce((a, b) => a > b ? a : b);
    final openMinor = snapshot.openValueMinor;
    final weightedShare = openMinor > 0 ? (snapshot.weightedMinor / openMinor) * 100 : 0;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        if (!scope.canWrite) const ReadOnlyNotice(),
        Row(
          children: [
            Expanded(
              child: StatTile(
                label: ArOverview.kpiOpenPipeline,
                value: formatMoney(snapshot.openValueMinor),
                accent: Palette.brand,
                hint: '${data.dealTotals.openCount} ${ArOverview.kpiDealsCount}',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: StatTile(
                label: ArOverview.kpiWeightedForecast,
                value: formatMoney(snapshot.weightedMinor),
                accent: Palette.slate,
                hint: fillTemplate(ArOverview.kpiWeightedShare, {
                  'percent': formatPercent(weightedShare),
                }),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: StatTile(
                label: ArOverview.kpiWonRevenue,
                value: formatMoney(snapshot.wonValueMinor),
                accent: Palette.accent,
                hint: '${data.dealTotals.wonCount} ${ArOverview.kpiWonCount}',
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: StatTile(
                label: ArOverview.kpiActiveTasks,
                value: formatCount(snapshot.openTasks),
                accent: Palette.amber,
                hint: '${data.overdue} ${ArOverview.kpiOverdueCount}',
              ),
            ),
          ],
        ),
        if (dealsOn) ...[
          const SizedBox(height: 10),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(ArOverview.kpiOpenPipeline, style: Txt.smallStrong)),
                    Text(
                      formatPercent(weightedShare),
                      style: Txt.smallStrong.copyWith(color: Palette.brand),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Sparkline(
                  points: _weekly(data.trend, (day) => day.openValueMinor),
                  color: Palette.brand,
                ),
                const SizedBox(height: 2),
                Text(ArOverview.trendOpenWeekly, style: Txt.small.copyWith(fontSize: 10)),
              ],
            ),
          ),
        ],
        if (dealsOn && stageRows.isNotEmpty) ...[
          const SizedBox(height: 16),
          SectionTitle(
            title: ArOverview.chartPipelineTitle,
            subtitle: ArOverview.chartPipelineSubtitle,
            actionLabel: ArOverview.viewAllDeals,
            onAction: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const DealsScreen()),
            ),
          ),
          AppCard(
            child: Column(
              children: [
                for (final row in stageRows)
                  BarRow(
                    label: stageById[row.stageId]!.name,
                    value: row.totalMinor,
                    maxValue: maxStage,
                    color: stageColor(stageById[row.stageId]!.color),
                    trailing: formatMoney(row.totalMinor),
                  ),
              ],
            ),
          ),
        ],
        if (leadsOn) ...[
          const SizedBox(height: 16),
          SectionTitle(
            title: ArOverview.chartLeadsTitle,
            subtitle: ArOverview.chartLeadsSubtitle,
          ),
          AppCard(
            child: DonutChart(
              segments: [
                DonutSegment(
                  label: ArLeadsStatuses.new_,
                  count: data.leadCounts.newCount,
                  color: Palette.sky,
                ),
                DonutSegment(
                  label: ArLeadsStatuses.contacted,
                  count: data.leadCounts.contacted,
                  color: Palette.amber,
                ),
                DonutSegment(
                  label: ArLeadsStatuses.qualified,
                  count: data.leadCounts.qualified,
                  color: Palette.brand,
                ),
                DonutSegment(
                  label: ArLeadsStatuses.won,
                  count: data.leadCounts.won,
                  color: Palette.accent,
                ),
                DonutSegment(
                  label: ArLeadsStatuses.lost,
                  count: data.leadCounts.lost,
                  color: Palette.rose,
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),
        SectionTitle(
          title: ArOverview.upcomingTasksTitle,
          actionLabel: ArOverview.viewAllActivities,
          onAction: () => Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (_) => const ActivitiesScreen()),
          ),
        ),
        AppCard(
          padding: const EdgeInsets.fromLTRB(12, 6, 12, 6),
          child: data.activities.isEmpty
              ? const InlineEmpty(message: ArOverview.noPendingTasks)
              : Column(
                  children: [
                    for (final activity in data.activities)
                      _TaskRow(activity: activity, onChanged: _reload),
                  ],
                ),
        ),
        if (dealsOn) ...[
          const SizedBox(height: 16),
          SectionTitle(
            title: ArOverview.recentDealsTitle,
            actionLabel: ArOverview.viewAllDeals,
            onAction: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const DealsScreen()),
            ),
          ),
          AppCard(
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
            child: data.deals.isEmpty
                ? const InlineEmpty(message: ArDeals.empty)
                : Column(
                    children: [
                      for (final deal in data.deals)
                        RecordRow(
                          title: deal.title,
                          subtitle: stageById[deal.stageId]?.name ?? '—',
                          trailing: Text(
                            formatMoney(deal.amountMinor),
                            style: Txt.smallStrong.copyWith(color: Palette.brand),
                          ),
                          onTap: () => Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => DealDetailScreen(dealId: deal.id),
                            ),
                          ),
                        ),
                    ],
                  ),
          ),
        ],
        if (leadsOn) ...[
          const SizedBox(height: 16),
          SectionTitle(
            title: ArOverview.recentLeadsTitle,
            actionLabel: ArOverview.viewAllLeads,
            onAction: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const LeadsScreen()),
            ),
          ),
          AppCard(
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
            child: data.leads.isEmpty
                ? const InlineEmpty(message: ArLeads.empty)
                : Column(
                    children: [
                      for (final lead in data.leads)
                        RecordRow(
                          title: lead.name,
                          subtitle: lead.phone ?? lead.companyName ?? '—',
                          trailing: leadStatusBadge(lead.status),
                          onTap: () => Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => LeadDetailScreen(leadId: lead.id),
                            ),
                          ),
                        ),
                    ],
                  ),
          ),
        ],
      ],
    );
  }
}

/// A task on the dashboard: one tap on the box marks it done, which is the whole point of
/// putting the list here.
class _TaskRow extends StatefulWidget {
  const _TaskRow({required this.activity, required this.onChanged});

  final Activity activity;
  final VoidCallback onChanged;

  @override
  State<_TaskRow> createState() => _TaskRowState();
}

class _TaskRowState extends State<_TaskRow> {
  bool _busy = false;

  Future<void> _complete() async {
    if (_busy) return;
    setState(() { _busy = true; });
    final scope = AppScope.of(context);
    final done = await runWrite(
      context,
      () => scope.api.updateActivity(
        widget.activity.id,
        {'completed_at': DateTime.now().toUtc().toIso8601String()},
      ),
      success: ArCommon.toastTaskCompleted,
    );
    if (!mounted) return;
    setState(() { _busy = false; });
    if (done) widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final activity = widget.activity;
    final overdue = isOverdue(activity.dueAt, activity.completedAt);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          InkWell(
            onTap: _busy ? null : _complete,
            borderRadius: BorderRadius.circular(6),
            child: Container(
              width: 26,
              height: 26,
              decoration: BoxDecoration(
                color: Palette.card,
                borderRadius: BorderRadius.circular(7),
                border: Border.all(color: Palette.border),
              ),
              child: _busy
                  ? const Padding(
                      padding: EdgeInsets.all(5),
                      child: CircularProgressIndicator(strokeWidth: 1.8),
                    )
                  : const Icon(Icons.check_rounded, size: 15, color: Palette.accent),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  activity.subject,
                  style: Txt.bodyStrong.copyWith(fontSize: 12.5),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                Text(
                  activity.dueAt != null
                      ? formatDate(activity.dueAt)
                      : activityKindLabel(activity.kind),
                  style: Txt.small.copyWith(
                    fontSize: 10.5,
                    color: overdue ? Palette.rose : Palette.muted,
                  ),
                ),
              ],
            ),
          ),
          priorityBadge(activity.priority),
        ],
      ),
    );
  }
}
