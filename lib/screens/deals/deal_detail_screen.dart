import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../activities/activity_form_sheet.dart';
import '../shell.dart';
import 'deal_form_screen.dart';

/// One deal: where it sits in the pipeline, what it is worth, and what has happened on it.
class DealDetailScreen extends StatefulWidget {
  const DealDetailScreen({super.key, required this.dealId});

  final String dealId;

  @override
  State<DealDetailScreen> createState() => _DealDetailScreenState();
}

class _DealDetailScreenState extends State<DealDetailScreen> with ScopeLoader<DealDetailScreen> {
  late Future<({Deal? deal, List<Stage> stages, List<Activity> timeline})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({Deal? deal, List<Stage> stages, List<Activity> timeline})> _load() async {
    final api = AppScope.read(context).api;
    final results = await Future.wait([
      api.deal(widget.dealId),
      api.stages(),
      api.activitiesPage(ActivitiesQuery(
        dealId: widget.dealId,
        tab: 'all',
        sort: 'created_at',
        dir: 'desc',
        pageSize: 30,
      )),
    ]);
    return (
      deal: results[0] as Deal?,
      stages: results[1] as List<Stage>,
      timeline: (results[2] as Paged<Activity>).rows,
    );
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _changeStage(Deal deal, List<Stage> stages) async {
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
              subtitle: Text(
                fillTemplate(ArDeals.probabilityPrefix, {'value': '${stage.probability}'}),
                style: Txt.small,
              ),
              trailing: stage.id == deal.stageId
                  ? const Icon(Icons.check_rounded, size: 18, color: Palette.accent)
                  : null,
              onTap: () => Navigator.of(sheetContext).pop(stage),
            ),
        ],
      ),
    );
    if (picked == null || !mounted || picked.id == deal.stageId) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.updateDeal(deal.id, {'stage_id': picked.id}),
      success: ArCommon.toastStageMoved,
    );
    if (ok) _reload();
  }

  Future<void> _delete(Deal deal) async {
    final confirmed = await confirmAction(
      context,
      title: ArDeals.deleteConfirmTitle,
      message: ArDeals.deleteConfirmMessage,
      confirmLabel: ArCommon.delete,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(context, () => api.deleteDeal(deal.id), success: ArCommon.toastDeleted);
    if (!mounted) return;
    if (ok) Navigator.of(context).pop();
  }

  Future<void> _logActivity(Deal deal) async {
    final added = await openActivityForm(context, dealId: deal.id);
    if (added) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<({Deal? deal, List<Stage> stages, List<Activity> timeline})>(
      future: _future,
      builder: (context, snapshot) {
        final data = snapshot.data;
        final deal = data?.deal;
        Stage? stage;
        if (deal != null) {
          for (final candidate in data!.stages) {
            if (candidate.id == deal.stageId) {
              stage = candidate;
              break;
            }
          }
        }
        return Scaffold(
          appBar: PhoneAppBar(
            title: deal?.title ?? ArDeals.title,
            subtitle: stage?.name ?? ArDeals.subtitle,
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (deal != null && scope.canWrite) ...[
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openDealForm(context, deal: deal);
                    if (saved == true) _reload();
                  },
                ),
                BarAction(
                  icon: Icons.delete_outline_rounded,
                  tooltip: ArCommon.delete,
                  onPressed: () => _delete(deal),
                ),
              ],
            ],
          ),
          body: Builder(
            builder: (context) {
              if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
              if (snapshot.hasError) {
                return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
              }
              if (deal == null) return const EmptyState(message: ArCommon.noResults);
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(deal.title, style: Txt.h2, maxLines: 2),
                            ),
                            priorityBadge(deal.priority),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(formatMoney(deal.amountMinor), style: Txt.money.copyWith(fontSize: 22)),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            if (stage != null)
                              Pill(
                                label: stage.name,
                                color: stageColor(stage.color),
                                icon: Icons.account_tree_outlined,
                              ),
                            const SizedBox(width: 6),
                            if (stage != null)
                              Flexible(
                                child: Text(
                                  fillTemplate(ArDeals.probabilityPrefix, {'value': '${stage.probability}'}),
                                  style: Txt.small,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (scope.canWrite)
                    ActionRow(
                      actions: [
                        ActionItem(
                          label: ArDeals.stageLabel,
                          icon: Icons.swap_horiz_rounded,
                          onTap: () => _changeStage(deal, data!.stages),
                        ),
                        ActionItem(
                          label: ArLeads.logActivityButton,
                          icon: Icons.add_task_rounded,
                          color: Palette.amber,
                          onTap: () => _logActivity(deal),
                        ),
                        ActionItem(
                          label: ArCommon.edit,
                          icon: Icons.edit_outlined,
                          color: Palette.violet,
                          onTap: () async {
                            final saved = await openDealForm(context, deal: deal);
                            if (saved == true) _reload();
                          },
                        ),
                      ],
                    ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      children: [
                        InfoRow(
                          label: ArDeals.amountLabel,
                          value: formatMoney(deal.amountMinor),
                        ),
                        InfoRow(
                          label: ArDeals.expectedCloseLabel,
                          value: formatDate(deal.expectedCloseDate),
                        ),
                        InfoRow(label: ArDeals.priorityLabel, value: priorityLabel(deal.priority)),
                        InfoRow(label: ArCommon.createdAt, value: formatDate(deal.createdAt)),
                      ],
                    ),
                  ),
                  if (deal.notes != null && deal.notes!.trim().isNotEmpty) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(ArDeals.notesLabel, style: Txt.smallStrong),
                          const SizedBox(height: 6),
                          Text(deal.notes!, style: Txt.body),
                        ],
                      ),
                    ),
                  ],
                  if (deal.lostReason != null && deal.lostReason!.trim().isNotEmpty) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(ArDeals.lostReasonLabel, style: Txt.smallStrong),
                          const SizedBox(height: 6),
                          Text(deal.lostReason!, style: Txt.body.copyWith(color: Palette.rose)),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  SectionTitle(
                    title: ArLeads.timelineTitle,
                    subtitle: ArLeads.logSubtitle,
                    actionLabel: scope.canWrite ? ArLeads.logActivityButton : null,
                    onAction: scope.canWrite ? () => _logActivity(deal) : null,
                  ),
                  AppCard(child: ActivityTimeline(activities: data!.timeline)),
                ],
              );
            },
          ),
        );
      },
    );
  }
}
