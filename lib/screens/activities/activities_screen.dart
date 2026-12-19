import 'package:flutter/material.dart';

import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/fields.dart';
import '../../ui/paged_list.dart';
import '../../ui/scope.dart';
import '../../ui/states.dart';
import '../shell.dart';
import 'activity_form_sheet.dart';

/// Tasks and follow-ups: what is due today, what is late, and what is done.
///
/// The three windows are the web app's own tabs, and each is counted by the database for the
/// same window its list uses, so a tab's number and its rows cannot disagree.
class ActivitiesScreen extends StatefulWidget {
  const ActivitiesScreen({super.key, this.dueOnly = false});

  /// The reminders screen is the same list with only dated rows in it.
  final bool dueOnly;

  @override
  State<ActivitiesScreen> createState() => _ActivitiesScreenState();
}

class _ActivitiesScreenState extends State<ActivitiesScreen>
    with ScopeLoader<ActivitiesScreen> {
  final _search = TextEditingController();
  String _tab = 'today';
  String _term = '';
  int _reload = 0;
  ActivityTabCounts _counts = const ActivityTabCounts();

  @override
  void onScopeReady() {
    _loadCounts();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _loadCounts() async {
    try {
      final counts = await AppScope.read(context).api.activityCounts(dueOnly: widget.dueOnly);
      if (mounted) setState(() { _counts = counts; });
    } catch (_) {
      // The counters are context; the list still loads without them.
    }
  }

  void _apply(String term, String tab) {
    setState(() {
      _term = term;
      _tab = tab;
      _reload += 1;
    });
  }

  Future<void> _complete(Activity activity) async {
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.updateActivity(
        activity.id,
        {'completed_at': DateTime.now().toUtc().toIso8601String()},
      ),
      success: ArCommon.toastTaskCompleted,
    );
    if (!ok) return;
    _loadCounts();
    _apply(_term, _tab);
  }

  Future<void> _reopen(Activity activity) async {
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.updateActivity(activity.id, {'completed_at': null}),
      success: ArCommon.toastStatusUpdated,
    );
    if (!ok) return;
    _loadCounts();
    _apply(_term, _tab);
  }

  Future<void> _add() async {
    final added = await openActivityForm(context);
    if (!added) return;
    _loadCounts();
    _apply(_term, _tab);
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    final title = widget.dueOnly ? ArApp.navReminders : ArActivities.title;
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(title, style: Txt.h2),
            Text(ArActivities.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('activities_add'),
              onPressed: _add,
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArActivities.addButton,
            ),
        ],
      ),
      body: PagedList<Activity>(
        reloadToken: _reload,
        emptyMessage: _tab == 'completed' ? ArActivities.empty : ArActivities.empty,
        header: [
          if (!scope.canWrite) const ReadOnlyNotice(),
          AppSearchField(
            controller: _search,
            hint: ArActivities.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim(), _tab),
          ),
          const SizedBox(height: 10),
          FilterChips(
            selected: _tab,
            onSelected: (value) => _apply(_term, value),
            options: [
              FilterOption(value: 'today', label: ArActivities.tabToday, count: _counts.today),
              FilterOption(value: 'overdue', label: ArActivities.tabOverdue, count: _counts.overdue),
              FilterOption(
                value: 'pending',
                label: ArActivities.tabPending,
                count: _counts.pending,
              ),
              FilterOption(
                value: 'completed',
                label: ArActivities.tabCompleted,
                count: _counts.completed,
              ),
              FilterOption(value: 'all', label: ArActivities.tabAll, count: _counts.all),
            ],
          ),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.activitiesPage(
          ActivitiesQuery(
            page: page,
            tab: _tab,
            search: _term,
            dueOnly: widget.dueOnly,
          ),
        ),
        itemBuilder: (context, activity) {
          final overdue = isOverdue(activity.dueAt, activity.completedAt);
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
              child: Row(
                children: [
                  InkWell(
                    onTap: !scope.canWrite
                        ? null
                        : () => activity.isDone ? _reopen(activity) : _complete(activity),
                    borderRadius: BorderRadius.circular(7),
                    child: Container(
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        color: activity.isDone ? Palette.accentSoft : Palette.card,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(
                          color: activity.isDone ? Palette.accent : Palette.border,
                        ),
                      ),
                      child: Icon(
                        activity.isDone ? Icons.check_rounded : Icons.circle_outlined,
                        size: 16,
                        color: activity.isDone ? Palette.accent : Palette.mutedSoft,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          activity.subject,
                          style: Txt.bodyStrong.copyWith(
                            fontSize: 12.5,
                            decoration: activity.isDone ? TextDecoration.lineThrough : null,
                            color: activity.isDone ? Palette.muted : Palette.ink,
                          ),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 2),
                        Row(
                          children: [
                            Icon(activityKindIcon(activity.kind), size: 12, color: Palette.mutedSoft),
                            const SizedBox(width: 4),
                            Flexible(
                              child: Text(
                                activityKindLabel(activity.kind),
                                style: Txt.small.copyWith(fontSize: 10),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            if (activity.dueAt != null) ...[
                              Text(' · ', style: Txt.small.copyWith(fontSize: 10)),
                              Flexible(
                                child: Text(
                                  formatDate(activity.dueAt),
                                  style: Txt.small.copyWith(
                                    fontSize: 10,
                                    color: overdue ? Palette.rose : Palette.muted,
                                  ),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ],
                          ],
                        ),
                        if (activity.recordLabel != null)
                          Text(
                            activity.recordLabel!,
                            style: Txt.small.copyWith(fontSize: 10, color: Palette.mutedSoft),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                      ],
                    ),
                  ),
                  priorityBadge(activity.priority),
                ],
              ),
            ),
          );
        },
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: _add,
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArActivities.addButton, style: Txt.button),
            )
          : null,
    );
  }
}
