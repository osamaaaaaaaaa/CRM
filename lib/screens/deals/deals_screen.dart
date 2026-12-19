import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../shell.dart';
import 'deal_detail_screen.dart';
import 'deal_form_screen.dart';

/// The pipeline as a board of stages, one column at a time.
///
/// A phone cannot show five columns at once, so the board is a sideways strip that snaps to a
/// stage: each column is a thumb's width, and the deal moves by dragging it onto another
/// column's header or by picking the stage in its menu. Both do the same write.
class DealsScreen extends StatefulWidget {
  const DealsScreen({super.key});

  @override
  State<DealsScreen> createState() => _DealsScreenState();
}

class _DealsScreenState extends State<DealsScreen> with ScopeLoader<DealsScreen> {
  late Future<({List<Stage> stages, List<Deal> deals, DashboardSnapshot snapshot})> _future;
  final _scroll = ScrollController();

  @override
  void onScopeReady() {
    _future = _load();
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<({List<Stage> stages, List<Deal> deals, DashboardSnapshot snapshot})> _load() async {
    final scope = AppScope.of(context);
    final results = await Future.wait([
      scope.api.stages(),
      scope.api.deals(limit: 200),
      scope.api.dashboardSnapshot(todayInCairo()),
    ]);
    return (
      stages: results[0] as List<Stage>,
      deals: results[1] as List<Deal>,
      snapshot: results[2] as DashboardSnapshot,
    );
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _move(Deal deal, Stage stage) async {
    final api = AppScope.of(context).api;
    final ok = await runWrite(
      context,
      () => api.updateDeal(deal.id, {'stage_id': stage.id}),
      success: ArCommon.toastStageMoved,
    );
    if (ok) _reload();
  }

  Future<void> _pickStage(Deal deal, List<Stage> stages) async {
    final picked = await showAppSheet<Stage>(
      context,
      title: ArDeals.stageLabel,
      subtitle: deal.title,
      builder: (sheetContext) => Column(
        children: [
          for (final stage in stages)
            ListTile(
              leading: ColorDot(color: stageColor(stage.color)),
              title: Text(stage.name, style: Txt.bodyStrong),
              trailing: Text(
                fillTemplate(ArDeals.probabilityPrefix, {'value': '${stage.probability}'}),
                style: Txt.small,
              ),
              onTap: () => Navigator.of(sheetContext).pop(stage),
            ),
        ],
      ),
    );
    if (picked == null || !mounted) return;
    if (picked.id == deal.stageId) return;
    await _move(deal, picked);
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
            Text(ArDeals.title, style: Txt.h2),
            Text(ArDeals.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('deals_add'),
              onPressed: () async {
                final saved = await openDealForm(context);
                if (saved == true) _reload();
              },
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArDeals.addButton,
            ),
        ],
      ),
      body: FutureBuilder<({List<Stage> stages, List<Deal> deals, DashboardSnapshot snapshot})>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
          if (snapshot.hasError) {
            return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
          }
          final data = snapshot.data!;
          if (data.stages.isEmpty) {
            return EmptyState(message: ArDeals.empty);
          }
          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
                child: Column(
                  children: [
                    if (!scope.canWrite) const ReadOnlyNotice(),
                    Row(
                      children: [
                        Expanded(
                          child: StatTile(
                            label: ArDeals.kpiOpenTotal,
                            value: formatMoney(data.snapshot.openValueMinor),
                            accent: Palette.brand,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: StatTile(
                            label: ArDeals.kpiWeightedTotal,
                            value: formatMoney(data.snapshot.weightedMinor),
                            accent: Palette.slate,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: StatTile(
                            label: ArDeals.kpiWonTotal,
                            value: formatMoney(data.snapshot.wonValueMinor),
                            accent: Palette.accent,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: StatTile(
                            label: ArDeals.kpiLostTotal,
                            value: formatMoney(data.snapshot.lostValueMinor),
                            accent: Palette.rose,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              Expanded(child: _board(data.stages, data.deals)),
            ],
          );
        },
      ),
    );
  }

  Widget _board(List<Stage> stages, List<Deal> deals) {
    final width = MediaQuery.of(context).size.width;
    final columnWidth = (width * 0.82).clamp(240.0, 380.0);
    return ListView.separated(
      controller: _scroll,
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      itemCount: stages.length,
      separatorBuilder: (_, __) => const SizedBox(width: 12),
      itemBuilder: (context, index) {
        final stage = stages[index];
        final stageDeals = deals.where((deal) => deal.stageId == stage.id).toList();
        final total = stageDeals.fold<int>(0, (sum, deal) => sum + deal.amountMinor);
        return SizedBox(
          width: columnWidth,
          child: DragTarget<Deal>(
            onAcceptWithDetails: (details) {
              if (details.data.stageId != stage.id) _move(details.data, stage);
            },
            builder: (context, candidate, rejected) {
              final highlighted = candidate.isNotEmpty;
              return Container(
                decoration: BoxDecoration(
                  color: highlighted ? Palette.brandLight : Palette.slateSoft.withValues(alpha: 0.6),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: highlighted ? Palette.brand : Palette.border,
                    width: highlighted ? 1.5 : 1,
                  ),
                ),
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 10, 12, 8),
                      child: Row(
                        children: [
                          ColorDot(color: stageColor(stage.color)),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              stage.name,
                              style: Txt.bodyStrong,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          Text(
                            '${stageDeals.length}',
                            style: Txt.smallStrong.copyWith(color: Palette.muted),
                          ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              formatMoney(total),
                              style: Txt.smallStrong.copyWith(color: Palette.brand),
                            ),
                          ),
                          Text(
                            fillTemplate(ArDeals.probabilityPrefix, {'value': '${stage.probability}'}),
                            style: Txt.small.copyWith(fontSize: 10),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Expanded(
                      child: stageDeals.isEmpty
                          ? Center(
                              child: Padding(
                                padding: const EdgeInsets.all(12),
                                child: Text(ArDeals.empty, style: Txt.small, textAlign: TextAlign.center),
                              ),
                            )
                          : ListView.builder(
                              padding: const EdgeInsets.fromLTRB(8, 0, 8, 12),
                              itemCount: stageDeals.length,
                              itemBuilder: (context, index) {
                                final deal = stageDeals[index];
                                return LongPressDraggable<Deal>(
                                  data: deal,
                                  feedback: Material(
                                    color: Colors.transparent,
                                    child: SizedBox(width: columnWidth - 24, child: _dealCard(deal, stages, dragging: true)),
                                  ),
                                  childWhenDragging: Opacity(opacity: 0.35, child: _dealCard(deal, stages)),
                                  child: _dealCard(deal, stages),
                                );
                              },
                            ),
                    ),
                  ],
                ),
              );
            },
          ),
        );
      },
    );
  }

  Widget _dealCard(Deal deal, List<Stage> stages, {bool dragging = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Palette.card,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (_) => DealDetailScreen(dealId: deal.id)),
          ),
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.fromLTRB(10, 9, 6, 9),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Palette.border),
              boxShadow: dragging
                  ? const [BoxShadow(color: Color(0x1A0F172A), blurRadius: 14, offset: Offset(0, 6))]
                  : null,
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        deal.title,
                        style: Txt.bodyStrong.copyWith(fontSize: 12.5),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 3),
                      Text(
                        formatMoney(deal.amountMinor),
                        style: Txt.smallStrong.copyWith(color: Palette.brand),
                      ),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          priorityBadge(deal.priority),
                          if (deal.expectedCloseDate != null) ...[
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                formatDate(deal.expectedCloseDate),
                                style: Txt.small.copyWith(fontSize: 9.5),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ],
                  ),
                ),
                if (!dragging && AppScope.of(context).canWrite)
                  IconButton(
                    onPressed: () => _pickStage(deal, stages),
                    icon: const Icon(Icons.more_vert_rounded, size: 17),
                    color: Palette.mutedSoft,
                    tooltip: ArDeals.stageLabel,
                    visualDensity: VisualDensity.compact,
                    constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
