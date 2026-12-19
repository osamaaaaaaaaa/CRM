import 'dart:math' as math;

import '../data/api.dart';
import '../data/models.dart';
import 'format.dart';

/// The report and forecast arithmetic, kept out of the screens so it can be reasoned about on
/// its own. The rules are the web app's own, ported one for one:
///
/// * the pipeline and the trend count the rows created inside the range;
/// * the funnel follows one cohort of leads (the ones created inside the range) and looks at
///   every deal linked to them, whenever that deal was opened;
/// * a deal's weighted value is its amount times its stage's probability, rounded once.
int weightedAmountMinor(int amountMinor, int probability) =>
    (amountMinor * probability / 100).round();

int? _percent(int part, int whole) {
  if (whole <= 0) return null;
  return (part / whole * 100).round();
}

class PipelineRow {
  const PipelineRow({
    required this.stage,
    required this.count,
    required this.valueMinor,
    required this.weightedMinor,
  });

  final Stage stage;
  final int count;
  final int valueMinor;
  final int weightedMinor;
}

class SourceRow {
  const SourceRow({
    required this.key,
    required this.leads,
    required this.converted,
    required this.won,
    required this.sharePct,
    required this.conversionPct,
  });

  final String key;
  final int leads;
  final int converted;
  final int won;
  final int sharePct;
  final int? conversionPct;
}

class FunnelStep {
  const FunnelStep({required this.key, required this.count, required this.rateFromPrevPct});

  final String key;
  final int count;
  final int? rateFromPrevPct;
}

class TrendPoint {
  const TrendPoint({required this.label, required this.leads, required this.deals, required this.wonValueMinor});

  final String label;
  final int leads;
  final int deals;
  final int wonValueMinor;
}

class ReportData {
  const ReportData({
    required this.leads,
    required this.deals,
    required this.openValueMinor,
    required this.weightedMinor,
    required this.wonCount,
    required this.wonValueMinor,
    required this.lostCount,
    required this.conversionPct,
    required this.pipeline,
    required this.sources,
    required this.funnel,
    required this.trend,
  });

  final int leads;
  final int deals;
  final int openValueMinor;
  final int weightedMinor;
  final int wonCount;
  final int wonValueMinor;
  final int lostCount;
  final int? conversionPct;
  final List<PipelineRow> pipeline;
  final List<SourceRow> sources;
  final List<FunnelStep> funnel;
  final List<TrendPoint> trend;

  bool get hasData => leads > 0 || deals > 0;
}

/// Builds one report over a half-open range of instants.
ReportData buildReport({
  required List<ReportLeadRow> leads,
  required List<ReportDealRow> deals,
  required List<Stage> stages,
  required DateTime from,
  required DateTime to,
}) {
  bool inside(String? iso) {
    if (iso == null) return false;
    final time = DateTime.tryParse(iso);
    if (time == null) return false;
    return !time.isBefore(from) && time.isBefore(to);
  }

  final leadsInRange = leads.where((lead) => inside(lead.createdAt)).toList();
  final dealsInRange = deals.where((deal) => inside(deal.createdAt)).toList();
  final stageById = {for (final stage in stages) stage.id: stage};
  final ordered = [...stages]..sort((a, b) => a.position.compareTo(b.position));

  final pipeline = <PipelineRow>[];
  for (final stage in ordered) {
    final stageDeals = dealsInRange.where((deal) => deal.stageId == stage.id).toList();
    pipeline.add(PipelineRow(
      stage: stage,
      count: stageDeals.length,
      valueMinor: stageDeals.fold(0, (sum, deal) => sum + deal.amountMinor),
      weightedMinor: stageDeals.fold(
        0,
        (sum, deal) => sum + weightedAmountMinor(deal.amountMinor, stage.probability),
      ),
    ));
  }

  var openValue = 0;
  var weighted = 0;
  var wonCount = 0;
  var wonValue = 0;
  var lostCount = 0;
  for (final deal in dealsInRange) {
    final stage = stageById[deal.stageId];
    if (stage == null) continue;
    if (stage.isWon) {
      wonCount += 1;
      wonValue += deal.amountMinor;
    } else if (stage.isLost) {
      lostCount += 1;
    } else {
      openValue += deal.amountMinor;
      weighted += weightedAmountMinor(deal.amountMinor, stage.probability);
    }
  }

  final leadsWithDeal = <String>{};
  final leadsWithWonDeal = <String>{};
  for (final deal in deals) {
    final leadId = deal.leadId;
    if (leadId == null) continue;
    leadsWithDeal.add(leadId);
    if (stageById[deal.stageId]?.isWon ?? false) leadsWithWonDeal.add(leadId);
  }

  // Each step is a superset of the one below it, so the funnel cannot widen on the way down.
  final engaged = leadsInRange
      .where((lead) =>
          lead.status != 'new' || lead.convertedContactId != null || leadsWithDeal.contains(lead.id))
      .length;
  final withDeal = leadsInRange.where((lead) => leadsWithDeal.contains(lead.id)).length;
  final withWonDeal = leadsInRange.where((lead) => leadsWithWonDeal.contains(lead.id)).length;

  final counts = [leadsInRange.length, engaged, withDeal, withWonDeal];
  const keys = ['leads', 'engaged', 'deal', 'won'];
  final funnel = <FunnelStep>[
    for (var i = 0; i < counts.length; i++)
      FunnelStep(
        key: keys[i],
        count: counts[i],
        rateFromPrevPct: i == 0 ? null : _percent(counts[i], counts[i - 1]),
      ),
  ];

  final sourceTotals = <String, ({int leads, int converted, int won})>{};
  for (final lead in leadsInRange) {
    final key = (lead.source ?? '').trim().isEmpty ? 'none' : lead.source!.trim();
    final current = sourceTotals[key] ?? (leads: 0, converted: 0, won: 0);
    sourceTotals[key] = (
      leads: current.leads + 1,
      converted: current.converted + (lead.convertedContactId != null ? 1 : 0),
      won: current.won + (lead.status == 'won' ? 1 : 0),
    );
  }
  final sources = sourceTotals.entries
      .map((entry) => SourceRow(
            key: entry.key,
            leads: entry.value.leads,
            converted: entry.value.converted,
            won: entry.value.won,
            sharePct: _percent(entry.value.leads, leadsInRange.length) ?? 0,
            conversionPct: _percent(entry.value.won, entry.value.leads),
          ))
      .toList()
    ..sort((a, b) => b.leads.compareTo(a.leads));

  // The trend is daily for a short range and weekly for a long one, so the columns stay legible.
  final days = to.difference(from).inDays;
  final bucketDays = days <= 14 ? 1 : (days <= 60 ? 7 : 30);
  final buckets = <String, TrendPoint>{};
  void addPoint(String? iso, int leadsDelta, int dealsDelta, int wonValueDelta) {
    if (iso == null) return;
    final time = DateTime.tryParse(iso);
    if (time == null) return;
    if (time.isBefore(from) || !time.isBefore(to)) return;
    final offset = time.difference(from).inDays;
    final index = offset ~/ bucketDays;
    final start = from.add(Duration(days: index * bucketDays));
    final label = '${start.day}/${start.month}';
    final current = buckets[label] ?? const TrendPoint(label: '', leads: 0, deals: 0, wonValueMinor: 0);
    buckets[label] = TrendPoint(
      label: label,
      leads: current.leads + leadsDelta,
      deals: current.deals + dealsDelta,
      wonValueMinor: current.wonValueMinor + wonValueDelta,
    );
  }

  for (final lead in leadsInRange) {
    addPoint(lead.createdAt, 1, 0, 0);
  }
  for (final deal in dealsInRange) {
    final won = stageById[deal.stageId]?.isWon ?? false;
    addPoint(deal.createdAt, 0, 1, won ? deal.amountMinor : 0);
  }

  return ReportData(
    leads: leadsInRange.length,
    deals: dealsInRange.length,
    openValueMinor: openValue,
    weightedMinor: weighted,
    wonCount: wonCount,
    wonValueMinor: wonValue,
    lostCount: lostCount,
    conversionPct: _percent(withWonDeal, leadsInRange.length),
    pipeline: pipeline,
    sources: sources,
    funnel: funnel,
    trend: buckets.values.toList(),
  );
}

// ---------------------------------------------------------------------------------------------
// Forecast
// ---------------------------------------------------------------------------------------------

class ForecastStageRow {
  const ForecastStageRow({
    required this.stage,
    required this.count,
    required this.valueMinor,
    required this.weightedMinor,
  });

  final Stage stage;
  final int count;
  final int valueMinor;
  final int weightedMinor;
}

class ForecastOwnerRow {
  const ForecastOwnerRow({
    required this.name,
    required this.wonMinor,
    required this.wonCount,
    required this.weightedMinor,
    required this.openCount,
    required this.targetMinor,
    required this.forecastMinor,
    required this.attainmentPct,
    required this.gapMinor,
  });

  final String name;
  final int wonMinor;
  final int wonCount;
  final int weightedMinor;
  final int openCount;
  final int? targetMinor;
  final int forecastMinor;
  final int? attainmentPct;
  final int? gapMinor;
}

class ForecastData {
  const ForecastData({
    required this.wonMinor,
    required this.wonCount,
    required this.weightedMinor,
    required this.openCount,
    required this.forecastMinor,
    required this.targetMinor,
    required this.gapMinor,
    required this.attainmentPct,
    required this.stages,
    required this.owners,
    required this.noCloseDateCount,
    required this.noCloseDateMinor,
    required this.otherMonthCount,
    required this.otherMonthMinor,
  });

  final int wonMinor;
  final int wonCount;
  final int weightedMinor;
  final int openCount;
  final int forecastMinor;
  final int? targetMinor;
  final int gapMinor;
  final int? attainmentPct;
  final List<ForecastStageRow> stages;
  final List<ForecastOwnerRow> owners;
  final int noCloseDateCount;
  final int noCloseDateMinor;
  final int otherMonthCount;
  final int otherMonthMinor;
}

/// One month's forecast for the tenant.
///
/// What has been won is measured on the deal's own creation date, which is the basis the
/// reports use; the forward part is the open pipeline whose expected close date falls inside
/// the month, weighted by its stage. A deal with no close date is shown on its own and never
/// guessed into the month.
ForecastData buildForecast({
  required List<Deal> deals,
  required List<Stage> stages,
  required List<SalesTarget> targets,
  required List<TeamMember> members,
  required DateTime monthStart,
  required DateTime monthEnd,
}) {
  final stageById = {for (final stage in stages) stage.id: stage};
  var wonMinor = 0;
  var wonCount = 0;
  var weighted = 0;
  var openCount = 0;
  var noCloseCount = 0;
  var noCloseMinor = 0;
  var otherMonthCount = 0;
  var otherMonthMinor = 0;
  final stageTotals = <String, ({int count, int value, int weighted})>{};
  final ownerTotals = <String, ({int wonMinor, int wonCount, int weighted, int openCount})>{};

  String monthKey(DateTime date) => '${date.year}-${date.month.toString().padLeft(2, '0')}';
  final wantedMonth = monthKey(monthStart);

  for (final deal in deals) {
    final stage = stageById[deal.stageId];
    if (stage == null) continue;
    final created = DateTime.tryParse(deal.createdAt ?? '');
    final insideMonth = created != null && !created.isBefore(monthStart) && created.isBefore(monthEnd);
    final ownerKey = deal.ownerId ?? '';

    if (stage.isWon) {
      if (insideMonth) {
        wonMinor += deal.amountMinor;
        wonCount += 1;
        final current = ownerTotals[ownerKey] ?? (wonMinor: 0, wonCount: 0, weighted: 0, openCount: 0);
        ownerTotals[ownerKey] = (
          wonMinor: current.wonMinor + deal.amountMinor,
          wonCount: current.wonCount + 1,
          weighted: current.weighted,
          openCount: current.openCount,
        );
      }
      continue;
    }
    if (stage.isLost) continue;

    final weightedDeal = weightedAmountMinor(deal.amountMinor, stage.probability);
    final close = deal.expectedCloseDate == null ? null : DateTime.tryParse(deal.expectedCloseDate!);
    if (close == null) {
      noCloseCount += 1;
      noCloseMinor += deal.amountMinor;
      continue;
    }
    if (monthKey(close) != wantedMonth) {
      otherMonthCount += 1;
      otherMonthMinor += deal.amountMinor;
      continue;
    }

    openCount += 1;
    weighted += weightedDeal;
    final stageRow = stageTotals[stage.id] ?? (count: 0, value: 0, weighted: 0);
    stageTotals[stage.id] = (
      count: stageRow.count + 1,
      value: stageRow.value + deal.amountMinor,
      weighted: stageRow.weighted + weightedDeal,
    );
    final owner = ownerTotals[ownerKey] ?? (wonMinor: 0, wonCount: 0, weighted: 0, openCount: 0);
    ownerTotals[ownerKey] = (
      wonMinor: owner.wonMinor,
      wonCount: owner.wonCount,
      weighted: owner.weighted + weightedDeal,
      openCount: owner.openCount + 1,
    );
  }

  final forecastMinor = wonMinor + weighted;
  var targetMinor = 0;
  for (final target in targets) {
    targetMinor += target.targetMinor;
  }

  final stageRows = stageTotals.entries
      .map((entry) => ForecastStageRow(
            stage: stageById[entry.key]!,
            count: entry.value.count,
            valueMinor: entry.value.value,
            weightedMinor: entry.value.weighted,
          ))
      .toList()
    ..sort((a, b) => a.stage.position.compareTo(b.stage.position));

  final memberById = {for (final member in members) member.userId: member};
  final ownerRows = <ForecastOwnerRow>[];
  for (final entry in ownerTotals.entries) {
    final member = memberById[entry.key];
    final name = member?.name ?? 'غير مسند';
    final target = targets.where((t) => t.userId == entry.key).fold<int>(0, (sum, t) => sum + t.targetMinor);
    final forecast = entry.value.wonMinor + entry.value.weighted;
    ownerRows.add(ForecastOwnerRow(
      name: name,
      wonMinor: entry.value.wonMinor,
      wonCount: entry.value.wonCount,
      weightedMinor: entry.value.weighted,
      openCount: entry.value.openCount,
      targetMinor: target > 0 ? target : null,
      forecastMinor: forecast,
      attainmentPct: target > 0 ? (forecast / target * 100).round() : null,
      gapMinor: target > 0 ? math.max(0, target - forecast) : null,
    ));
  }
  ownerRows.sort((a, b) => b.forecastMinor.compareTo(a.forecastMinor));

  return ForecastData(
    wonMinor: wonMinor,
    wonCount: wonCount,
    weightedMinor: weighted,
    openCount: openCount,
    forecastMinor: forecastMinor,
    targetMinor: targetMinor > 0 ? targetMinor : null,
    gapMinor: targetMinor > 0 ? math.max(0, targetMinor - forecastMinor) : 0,
    attainmentPct: targetMinor > 0 ? (forecastMinor / targetMinor * 100).round() : null,
    stages: stageRows,
    owners: ownerRows,
    noCloseDateCount: noCloseCount,
    noCloseDateMinor: noCloseMinor,
    otherMonthCount: otherMonthCount,
    otherMonthMinor: otherMonthMinor,
  );
}

/// The start of the Cairo month that holds [date].
DateTime monthStartOf(DateTime date) => DateTime(date.year, date.month, 1);

/// The first instant of the next month, which is the end of this one.
DateTime monthEndOf(DateTime date) => date.month == 12
    ? DateTime(date.year + 1, 1, 1)
    : DateTime(date.year, date.month + 1, 1);

/// The month a date falls in, as `YYYY-MM`, which is how a target row is keyed.
String monthKeyOf(DateTime date) => '${date.year}-${date.month.toString().padLeft(2, '0')}';

/// A range preset's bounds, in local instants.
({DateTime from, DateTime to}) rangeForPreset(String preset) {
  final now = cairoNow();
  final today = DateTime(now.year, now.month, now.day);
  switch (preset) {
    case 'week':
      return (from: today.subtract(const Duration(days: 6)), to: today.add(const Duration(days: 1)));
    case 'month':
      return (from: DateTime(now.year, now.month, 1), to: today.add(const Duration(days: 1)));
    case 'quarter':
      final quarterStartMonth = ((now.month - 1) ~/ 3) * 3 + 1;
      return (
        from: DateTime(now.year, quarterStartMonth, 1),
        to: today.add(const Duration(days: 1)),
      );
    case 'year':
      return (from: DateTime(now.year, 1, 1), to: today.add(const Duration(days: 1)));
    default:
      return (from: today.subtract(const Duration(days: 29)), to: today.add(const Duration(days: 1)));
  }
}
