import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/insights.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/charts.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/states.dart';

/// The reports screen: the pipeline, the sources, the funnel and the movement, over a range
/// the person picks.
///
/// Everything here is computed from the tenant's own leads and deals, by the same rules the web
/// app uses, and the footnote says which basis each block counts on.
class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});

  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> with ScopeLoader<ReportsScreen> {
  String _preset = 'month';
  late Future<ReportData> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<ReportData> _load() async {
    final api = AppScope.read(context).api;
    final bounds = rangeForPreset(_preset);
    final results = await Future.wait([
      api.reportRows(),
      api.stages(),
    ]);
    final rows = results[0] as ReportRows;
    return buildReport(
      leads: rows.leads,
      deals: rows.deals,
      stages: results[1] as List<Stage>,
      from: bounds.from,
      to: bounds.to,
    );
  }

  void _reload(String preset) {
    setState(() {
      _preset = preset;
      _future = _load();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(ArReports.title, style: Txt.h2),
            Text(ArReports.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
      ),
      body: FutureBuilder<ReportData>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
          if (snapshot.hasError) {
            return ErrorStateView(
              message: mapErrorToArabic(snapshot.error),
              onRetry: () => _reload(_preset),
            );
          }
          final data = snapshot.data!;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              FilterChips(
                selected: _preset,
                onSelected: _reload,
                options: const [
                  FilterOption(value: 'week', label: ArReportsPresets.last_7),
                  FilterOption(value: 'month', label: ArReportsPresets.this_month),
                  FilterOption(value: 'quarter', label: ArReportsPresets.last_90),
                  FilterOption(value: 'year', label: ArReportsPresets.this_year),
                ],
              ),
              const SizedBox(height: 12),
              if (!data.hasData)
                AppCard(child: InlineEmpty(message: ArReports.emptyRange))
              else ...[
                Row(
                  children: [
                    Expanded(
                      child: StatTile(
                        label: ArReports.kpiLeads,
                        value: formatCount(data.leads),
                        accent: Palette.sky,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: StatTile(
                        label: ArReports.kpiOpenValue,
                        value: formatMoney(data.openValueMinor),
                        accent: Palette.brand,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: StatTile(
                        label: ArReports.kpiWonValue,
                        value: formatMoney(data.wonValueMinor),
                        accent: Palette.accent,
                        hint: '${data.wonCount} ${ArReports.dealUnit}',
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: StatTile(
                        label: ArReports.kpiConversion,
                        value: data.conversionPct == null
                            ? ArReports.kpiConversionNone
                            : formatPercent(data.conversionPct),
                        accent: Palette.amber,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                SectionTitle(title: ArReports.pipelineTitle, subtitle: ArReports.pipelineSubtitle),
                AppCard(
                  child: data.pipeline.every((row) => row.count == 0)
                      ? const InlineEmpty(message: ArReports.pipelineEmpty)
                      : Column(
                          children: [
                            for (final row in data.pipeline)
                              if (row.count > 0)
                                BarRow(
                                  label: row.stage.name,
                                  value: row.valueMinor,
                                  maxValue: data.pipeline
                                      .map((r) => r.valueMinor)
                                      .fold<int>(1, (a, b) => a > b ? a : b),
                                  color: stageColor(row.stage.color),
                                  trailing: formatMoney(row.valueMinor),
                                ),
                          ],
                        ),
                ),
                const SizedBox(height: 16),
                SectionTitle(title: ArReports.sourceTitle, subtitle: ArReports.sourceSubtitle),
                AppCard(
                  padding: const EdgeInsets.fromLTRB(12, 6, 12, 8),
                  child: data.sources.isEmpty
                      ? const InlineEmpty(message: ArReports.sourcesEmpty)
                      : Column(
                          children: [
                            for (final source in data.sources.take(6))
                              RecordRow(
                                title: source.key == 'none' ? ArReports.noSource : source.key,
                                subtitle:
                                    '${source.leads} ${ArReports.leadUnit} · ${formatPercent(source.conversionPct)}',
                                trailing: Text(
                                  formatPercent(source.sharePct.toDouble()),
                                  style: Txt.smallStrong.copyWith(color: Palette.muted),
                                ),
                              ),
                          ],
                        ),
                ),
                const SizedBox(height: 16),
                SectionTitle(title: ArReports.funnelTitle, subtitle: ArReports.funnelSubtitle),
                AppCard(
                  child: Column(
                    children: [
                      for (final step in data.funnel)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 5),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text(funnelLabel(step.key), style: Txt.bodyStrong.copyWith(fontSize: 12.5)),
                              ),
                              Text(formatCount(step.count), style: Txt.smallStrong),
                              const SizedBox(width: 8),
                              SizedBox(
                                width: 74,
                                child: Text(
                                  step.rateFromPrevPct == null
                                      ? '—'
                                      : fillTemplate(ArReports.funnelRate, {
                                          'percent': '${step.rateFromPrevPct}',
                                        }),
                                  style: Txt.small.copyWith(fontSize: 10),
                                  textAlign: TextAlign.end,
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                SectionTitle(
                  title: ArReports.trendTitle,
                  subtitle: fillTemplate(ArReports.trendSubtitle, {'bucket': ArReportsTrendBuckets.day}),
                ),
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      ColumnChart(
                        values: data.trend.map((point) => point.leads).toList(),
                        color: Palette.brand,
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          const ColorDot(color: Palette.brand, size: 8),
                          const SizedBox(width: 5),
                          Text(ArReports.trendLeads, style: Txt.small.copyWith(fontSize: 10)),
                          const SizedBox(width: 12),
                          Text(
                            '${data.trend.length} × ${ArReportsTrendBuckets.day}',
                            style: Txt.small.copyWith(fontSize: 10),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Text(ArReports.basisNote, style: Txt.small.copyWith(fontSize: 10)),
              ],
            ],
          );
        },
      ),
    );
  }
}

String funnelLabel(String key) {
  switch (key) {
    case 'engaged':
      return ArReportsFunnelSteps.engaged;
    case 'deal':
      return ArReportsFunnelSteps.deal;
    case 'won':
      return ArReportsFunnelSteps.won;
    default:
      return ArReportsFunnelSteps.leads;
  }
}
