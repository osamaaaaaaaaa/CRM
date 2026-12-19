import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/insights.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/charts.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';

/// The month's forecast: what has been won, what the open pipeline is expected to bring, and
/// how that compares with the target each person was given.
class ForecastScreen extends StatefulWidget {
  const ForecastScreen({super.key});

  @override
  State<ForecastScreen> createState() => _ForecastScreenState();
}

class _ForecastScreenState extends State<ForecastScreen> with ScopeLoader<ForecastScreen> {
  late DateTime _month;
  late Future<ForecastData> _future;
  List<TeamMember> _members = const [];

  @override
  void onScopeReady() {
    _month = monthStartOf(cairoNow());
    _future = _load();
  }

  Future<ForecastData> _load() async {
    final api = AppScope.read(context).api;
    final end = monthEndOf(_month);
    final results = await Future.wait([
      api.allDeals(),
      api.stages(),
      api.salesTargets(monthKeyOf(_month), monthKeyOf(_month)),
      api.teamMembers(),
    ]);
    _members = results[3] as List<TeamMember>;
    return buildForecast(
      deals: results[0] as List<Deal>,
      stages: results[1] as List<Stage>,
      targets: results[2] as List<SalesTarget>,
      members: _members,
      monthStart: _month,
      monthEnd: end,
    );
  }

  void _shift(int months) {
    setState(() {
      _month = DateTime(_month.year, _month.month + months, 1);
      _future = _load();
    });
  }

  Future<void> _editTarget(ForecastOwnerRow owner) async {
    final member = _members.where((m) => m.name == owner.name).toList();
    if (member.isEmpty) return;
    final amount = await showAppSheet<String>(
      context,
      title: ArForecast.targetLabel,
      subtitle: member.first.name,
      builder: (_) => _TargetSheet(initial: owner.targetMinor),
    );
    if (amount == null || !mounted) return;
    final api = AppScope.read(context).api;
    final minor = parseMoney(amount);
    final ok = await runWrite(
      context,
      () async {
        if (minor == null || minor == 0) {
          final existing = await api.salesTargets(monthKeyOf(_month), monthKeyOf(_month));
          for (final target in existing) {
            if (target.userId == member.first.userId) await api.deleteTarget(target.id);
          }
          return;
        }
        await api.saveTarget({
          'user_id': member.first.userId,
          'period_start': '${monthKeyOf(_month)}-01',
          'target_minor': minor,
        });
      },
      success: ArForecast.savedTarget,
    );
    if (ok) setState(() { _future = _load(); });
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    final isCurrentMonth = monthKeyOf(_month) == monthKeyOf(cairoNow());
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(ArForecast.title, style: Txt.h2),
            Text(ArForecast.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          IconButton(
            onPressed: () => _shift(-1),
            icon: const Icon(Icons.chevron_right_rounded),
            tooltip: ArForecast.monthPrev,
          ),
          IconButton(
            onPressed: isCurrentMonth ? null : () => _shift(1),
            icon: const Icon(Icons.chevron_left_rounded),
            tooltip: ArForecast.monthNext,
          ),
        ],
      ),
      body: FutureBuilder<ForecastData>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
          if (snapshot.hasError) {
            return ErrorStateView(
              message: mapErrorToArabic(snapshot.error),
              onRetry: () => setState(() { _future = _load(); }),
            );
          }
          final data = snapshot.data!;
          final maxStage = data.stages.isEmpty
              ? 1
              : data.stages.map((row) => row.valueMinor).fold<int>(1, (a, b) => a > b ? a : b);
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              AppCard(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        '${ArForecast.title} · ${formatDate(_month.toIso8601String())}',
                        style: Txt.smallStrong,
                      ),
                    ),
                    if (!isCurrentMonth)
                      TextButton(
                        onPressed: () {
                          setState(() {
                            _month = monthStartOf(cairoNow());
                            _future = _load();
                          });
                        },
                        child: Text(ArForecast.monthNow, style: Txt.smallStrong),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: StatTile(
                      label: ArForecast.kpiForecast,
                      value: formatMoney(data.forecastMinor),
                      accent: Palette.brand,
                      hint: '${data.openCount} ${ArReports.dealUnit}',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: StatTile(
                      label: ArForecast.kpiWon,
                      value: formatMoney(data.wonMinor),
                      accent: Palette.accent,
                      hint: '${data.wonCount} ${ArReports.dealUnit}',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: StatTile(
                      label: ArForecast.kpiTarget,
                      value: data.targetMinor == null ? ArForecast.kpiTargetNone : formatMoney(data.targetMinor),
                      accent: Palette.slate,
                      hint: data.attainmentPct == null
                          ? null
                          : fillTemplate(ArForecast.attainmentValue, {
                              'percent': '${data.attainmentPct}',
                            }),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: StatTile(
                      label: ArForecast.kpiGap,
                      value: formatMoney(data.gapMinor),
                      accent: Palette.amber,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              SectionTitle(title: ArForecast.stageTitle, subtitle: ArForecast.stageSubtitle),
              AppCard(
                child: data.stages.isEmpty
                    ? const InlineEmpty(message: ArForecast.stageEmpty)
                    : Column(
                        children: [
                          for (final row in data.stages)
                            BarRow(
                              label: row.stage.name,
                              value: row.valueMinor,
                              maxValue: maxStage,
                              color: stageColor(row.stage.color),
                              trailing: formatMoney(row.weightedMinor),
                            ),
                        ],
                      ),
              ),
              if (data.noCloseDateCount > 0 || data.otherMonthCount > 0) ...[
                const SizedBox(height: 16),
                SectionTitle(title: ArForecast.unallocatedTitle),
                AppCard(
                  child: Column(
                    children: [
                      if (data.noCloseDateCount > 0)
                        InfoRow(
                          label: ArForecast.noCloseDate,
                          value: '${data.noCloseDateCount} · ${formatMoney(data.noCloseDateMinor)}',
                        ),
                      if (data.otherMonthCount > 0)
                        InfoRow(
                          label: ArForecast.otherMonth,
                          value: '${data.otherMonthCount} · ${formatMoney(data.otherMonthMinor)}',
                        ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 16),
              SectionTitle(title: ArForecast.targetsTitle, subtitle: ArForecast.targetsSubtitle),
              if (data.owners.isEmpty)
                AppCard(child: const InlineEmpty(message: ArForecast.noTargets))
              else
                for (final owner in data.owners)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AppCard(
                      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                      onTap: scope.canManage ? () => _editTarget(owner) : null,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              InitialAvatar(name: owner.name, size: 30),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(owner.name, style: Txt.bodyStrong, maxLines: 1),
                              ),
                              if (owner.targetMinor != null)
                                Text(
                                  fillTemplate(ArForecast.attainmentValue, {
                                    'percent': '${owner.attainmentPct ?? 0}',
                                  }),
                                  style: Txt.smallStrong.copyWith(
                                    color: (owner.attainmentPct ?? 0) >= 100
                                        ? Palette.accent
                                        : Palette.amber,
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  '${ArForecast.kpiWon}: ${formatMoney(owner.wonMinor)}',
                                  style: Txt.small.copyWith(fontSize: 10.5, color: Palette.accent),
                                ),
                              ),
                              Text(
                                '${ArForecast.kpiForecast}: ${formatMoney(owner.forecastMinor)}',
                                style: Txt.small.copyWith(fontSize: 10.5, color: Palette.brand),
                              ),
                            ],
                          ),
                          if (owner.targetMinor != null) ...[
                            const SizedBox(height: 4),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(4),
                              child: LinearProgressIndicator(
                                value: ((owner.forecastMinor / owner.targetMinor!) * 100)
                                    .clamp(0, 100)
                                    .toDouble() /
                                    100,
                                minHeight: 6,
                                backgroundColor: Palette.slateSoft,
                                valueColor: AlwaysStoppedAnimation<Color>(
                                  (owner.attainmentPct ?? 0) >= 100 ? Palette.accent : Palette.brand,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
              const SizedBox(height: 8),
              Text(ArForecast.basisNote, style: Txt.small.copyWith(fontSize: 10)),
            ],
          );
        },
      ),
    );
  }
}

class _TargetSheet extends StatefulWidget {
  const _TargetSheet({this.initial});

  final int? initial;

  @override
  State<_TargetSheet> createState() => _TargetSheetState();
}

class _TargetSheetState extends State<_TargetSheet> {
  late final TextEditingController _amount;

  @override
  void initState() {
    super.initState();
    _amount = TextEditingController(text: moneyInput(widget.initial));
  }

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppTextField(
          fieldKey: const Key('target_amount'),
          label: ArForecast.targetLabel,
          controller: _amount,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          ltr: true,
          hint: '0',
        ),
        SheetActions(
          onSubmit: () => Navigator.of(context).pop(_amount.text),
          submitLabel: ArForecast.saveTarget,
          onCancel: () => Navigator.of(context).pop(),
        ),
      ],
    );
  }
}
