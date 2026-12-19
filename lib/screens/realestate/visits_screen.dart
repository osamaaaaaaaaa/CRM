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
import '../../ui/sheets.dart';
import '../../ui/states.dart';

/// Site visits: who is coming to see which unit, and how it went.
class VisitsScreen extends StatefulWidget {
  const VisitsScreen({super.key});

  @override
  State<VisitsScreen> createState() => _VisitsScreenState();
}

class _VisitsScreenState extends State<VisitsScreen> with ScopeLoader<VisitsScreen> {
  final _search = TextEditingController();
  String _tab = 'today';
  String _term = '';
  int _reload = 0;
  Map<String, int> _counts = const {};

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
      final counts = await AppScope.read(context).api.visitCounts();
      if (mounted) setState(() { _counts = counts; });
    } catch (_) {
      // The tab numbers are context; the list still loads without them.
    }
  }

  void _apply(String term, String tab) {
    setState(() {
      _term = term;
      _tab = tab;
      _reload += 1;
    });
  }

  Future<void> _setOutcome(UnitVisit visit, String status) async {
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.updateVisit(visit.id, {
        'status': status,
        'completed_at': status == 'done' ? DateTime.now().toUtc().toIso8601String() : null,
      }),
      success: ArRealEstateVisits.updatedToast,
    );
    if (!ok) return;
    _loadCounts();
    _apply(_term, _tab);
  }

  Future<void> _add() async {
    final saved = await showAppSheet<bool>(
      context,
      title: ArRealEstateVisits.dialogTitle,
      builder: (_) => const _VisitSheet(),
    );
    if (saved == true) {
      _loadCounts();
      _apply(_term, _tab);
    }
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
            Text(ArRealEstateVisits.title, style: Txt.h2),
            Text(ArRealEstateVisits.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('visits_add'),
              onPressed: _add,
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArRealEstateVisits.newButton,
            ),
        ],
      ),
      body: PagedList<UnitVisit>(
        reloadToken: _reload,
        emptyMessage: switch (_tab) {
          'upcoming' => ArRealEstateVisits.emptyUpcoming,
          'past' => ArRealEstateVisits.emptyPast,
          _ => ArRealEstateVisits.emptyToday,
        },
        header: [
          FilterChips(
            selected: _tab,
            onSelected: (value) => _apply(_term, value),
            options: [
              FilterOption(
                value: 'today',
                label: ArRealEstateVisits.tabToday,
                count: _counts['today'],
              ),
              FilterOption(
                value: 'upcoming',
                label: ArRealEstateVisits.tabUpcoming,
                count: _counts['upcoming'],
              ),
              FilterOption(
                value: 'past',
                label: ArRealEstateVisits.tabPast,
                count: _counts['past'],
              ),
            ],
          ),
          const SizedBox(height: 8),
          AppSearchField(
            controller: _search,
            hint: ArRealEstateVisits.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim(), _tab),
          ),
          const SizedBox(height: 8),
        ],
        load: (page) => scope.api.visitsPage(VisitsQuery(page: page, tab: _tab, search: _term)),
        itemBuilder: (context, visit) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 8, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        visit.title ?? visit.unitCode ?? ArRealEstateVisits.titleLabel,
                        style: Txt.bodyStrong,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Pill(
                      label: visitStatusLabel(visit.status),
                      color: visitStatusColor(visit.status),
                    ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  [
                    formatDateTime(visit.scheduledAt),
                    visit.leadName,
                    visit.unitCode,
                  ].whereType<String>().join(' · '),
                  style: Txt.small.copyWith(fontSize: 10.5),
                ),
                if (scope.canWrite && visit.status == 'scheduled')
                  Row(
                    children: [
                      TextButton(
                        onPressed: () => _setOutcome(visit, 'done'),
                        child: Text(
                          ArRealEstateVisits.doneButton,
                          style: Txt.smallStrong.copyWith(color: Palette.accent),
                        ),
                      ),
                      TextButton(
                        onPressed: () => _setOutcome(visit, 'no_show'),
                        child: Text(
                          ArRealEstateVisits.noShowButton,
                          style: Txt.smallStrong.copyWith(color: Palette.rose),
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: _add,
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArRealEstateVisits.newButton, style: Txt.button),
            )
          : null,
    );
  }
}

String visitStatusLabel(String status) {
  switch (status) {
    case 'done':
      return ArRealEstateVisits.statusDone;
    case 'canceled':
      return ArRealEstateVisits.statusCanceled;
    case 'no_show':
      return ArRealEstateVisits.statusNoShow;
    default:
      return ArRealEstateVisits.statusScheduled;
  }
}

Color visitStatusColor(String status) {
  switch (status) {
    case 'done':
      return Palette.accent;
    case 'canceled':
      return Palette.muted;
    case 'no_show':
      return Palette.rose;
    default:
      return Palette.brand;
  }
}

class _VisitSheet extends StatefulWidget {
  const _VisitSheet();

  @override
  State<_VisitSheet> createState() => _VisitSheetState();
}

class _VisitSheetState extends State<_VisitSheet> with ScopeLoader<_VisitSheet> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _notes = TextEditingController();
  late Future<List<Unit>> _units = Future.value(const <Unit>[]);
  late Future<List<Lead>> _leads = Future.value(const <Lead>[]);
  String? _unitId;
  String? _leadId;
  String _when = todayInCairo();
  bool _busy = false;
  String? _error;

  @override
  void onScopeReady() {
    final api = AppScope.read(context).api;
    setState(() {
      _units = api.units(limit: 200);
      _leads = api.recentLeads(limit: 200);
    });
  }

  @override
  void dispose() {
    _title.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_leadId == null) {
      setState(() { _error = ArRealEstateVisits.leadRequired; });
      return;
    }
    setState(() { _busy = true; });
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.createVisit({
        'lead_id': _leadId,
        'unit_id': _unitId,
        'scheduled_at': '${_when}T11:00:00',
        'title': _title.text.trim().isEmpty ? null : _title.text.trim(),
        'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
        'status': 'scheduled',
      }),
      success: ArRealEstateVisits.createdToast,
    );
    if (!mounted) return;
    if (!ok) {
      setState(() { _busy = false; });
      return;
    }
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(_error!, style: Txt.small.copyWith(color: Palette.rose)),
            ),
          FutureBuilder<List<Lead>>(
            future: _leads,
            builder: (context, snapshot) {
              final leads = snapshot.data ?? const <Lead>[];
              Lead? selected;
              for (final lead in leads) {
                if (lead.id == _leadId) selected = lead;
              }
              return AppPicker<Lead>(
                keyValue: const Key('visit_lead'),
                label: ArRealEstateVisits.leadLabel,
                value: selected,
                options: leads,
                allowClear: false,
                labelOf: (lead) => lead.name,
                onChanged: (lead) => setState(() { _leadId = lead?.id; }),
              );
            },
          ),
          FutureBuilder<List<Unit>>(
            future: _units,
            builder: (context, snapshot) {
              final units = snapshot.data ?? const <Unit>[];
              Unit? selected;
              for (final unit in units) {
                if (unit.id == _unitId) selected = unit;
              }
              return AppPicker<Unit>(
                label: ArRealEstateVisits.unitLabel,
                value: selected,
                options: units,
                labelOf: (unit) => unit.code,
                onChanged: (unit) => setState(() { _unitId = unit?.id; }),
              );
            },
          ),
          AppDateField(
            key: const Key('visit_when'),
            label: ArRealEstateVisits.whenLabel,
            value: _when,
            allowClear: false,
            onChanged: (value) => setState(() { _when = value ?? _when; }),
          ),
          AppTextField(label: ArRealEstateVisits.titleLabel, controller: _title),
          AppTextField(label: ArRealEstateVisits.notesLabel, controller: _notes, maxLines: 2),
          SheetActions(
            onSubmit: _save,
            busy: _busy,
            submitLabel: ArRealEstateVisits.saveButton,
            onCancel: () => Navigator.of(context).pop(false),
          ),
        ],
      ),
    );
  }
}
