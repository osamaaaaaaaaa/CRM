import 'package:flutter/material.dart';

import '../../core/errors.dart';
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
import '../shell.dart';

/// Units and their availability: what is free, what is held, and what is gone.
class UnitsScreen extends StatefulWidget {
  const UnitsScreen({super.key});

  @override
  State<UnitsScreen> createState() => _UnitsScreenState();
}

class _UnitsScreenState extends State<UnitsScreen> with ScopeLoader<UnitsScreen> {
  final _search = TextEditingController();
  String _status = '';
  String _term = '';
  int _reload = 0;
  UnitCounts _counts = const UnitCounts();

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
      final counts = await AppScope.read(context).api.unitCounts(UnitsQuery(search: _term));
      if (mounted) setState(() { _counts = counts; });
    } catch (_) {
      // The strip is context; the list still loads without it.
    }
  }

  void _apply(String term, String status) {
    setState(() {
      _term = term;
      _status = status;
      _reload += 1;
    });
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
            Text(ArUnits.title, style: Txt.h2),
            Text(ArUnits.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('units_add'),
              onPressed: () async {
                final saved = await openUnitForm(context);
                if (saved == true) {
                  _loadCounts();
                  _apply(_term, _status);
                }
              },
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArUnits.addButton,
            ),
        ],
      ),
      body: PagedList<Unit>(
        reloadToken: _reload,
        emptyMessage: _term.isEmpty && _status.isEmpty ? ArUnits.empty : ArCommon.noResults,
        header: [
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArUnits.kpiTotal,
                  value: formatCount(_counts.total),
                  accent: Palette.slate,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArUnits.kpiAvailable,
                  value: formatCount(_counts.available),
                  accent: Palette.accent,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArUnits.kpiReserved,
                  value: formatCount(_counts.reserved),
                  accent: Palette.amber,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArUnits.kpiSold,
                  value: formatCount(_counts.sold + _counts.contracted),
                  accent: Palette.brand,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          AppSearchField(
            controller: _search,
            hint: ArUnits.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim(), _status),
          ),
          const SizedBox(height: 10),
          FilterChips(
            selected: _status,
            onSelected: (value) => _apply(_term, value),
            options: const [
              FilterOption(value: '', label: ArCommon.all),
              FilterOption(value: 'available', label: ArUnitsStatuses.available),
              FilterOption(value: 'reserved', label: ArUnitsStatuses.reserved),
              FilterOption(value: 'contracted', label: ArUnitsStatuses.contracted),
              FilterOption(value: 'sold', label: ArUnitsStatuses.sold),
            ],
          ),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.unitsPage(
          UnitsQuery(page: page, search: _term, status: _status.isEmpty ? null : _status),
        ),
        itemBuilder: (context, unit) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => UnitDetailScreen(unitId: unit.id)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              unit.code,
                              style: Txt.bodyStrong,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 6),
                          unitStatusBadge(unit.status),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        [
                          unitTypeLabel(unit.unitType),
                          if (unit.areaSqm != null) '${unit.areaSqm} ${ArUnits.areaSuffix}',
                          if (unit.bedrooms != null) '${unit.bedrooms} ${ArUnits.roomsSuffix}',
                        ].join(' · '),
                        style: Txt.small.copyWith(fontSize: 10.5),
                      ),
                    ],
                  ),
                ),
                Text(
                  formatMoney(unit.priceMinor),
                  style: Txt.smallStrong.copyWith(color: Palette.brand),
                ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () async {
                final saved = await openUnitForm(context);
                if (saved == true) {
                  _loadCounts();
                  _apply(_term, _status);
                }
              },
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArUnits.addButton, style: Txt.button),
            )
          : null,
    );
  }
}

/// One unit: its specs, its price, and the two moves that matter — hold it, or open its deal.
class UnitDetailScreen extends StatefulWidget {
  const UnitDetailScreen({super.key, required this.unitId});

  final String unitId;

  @override
  State<UnitDetailScreen> createState() => _UnitDetailScreenState();
}

class _UnitDetailScreenState extends State<UnitDetailScreen> with ScopeLoader<UnitDetailScreen> {
  late Future<Unit?> _future;

  @override
  void onScopeReady() {
    _future = AppScope.read(context).api.unit(widget.unitId);
  }

  void _reload() => setState(() { _future = AppScope.read(context).api.unit(widget.unitId); });

  Future<void> _hold(Unit unit) async {
    final created = await showAppSheet<bool>(
      context,
      title: ArRealEstateReservations.title,
      subtitle: unit.code,
      builder: (_) => _HoldSheet(unit: unit),
    );
    if (created == true) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<Unit?>(
      future: _future,
      builder: (context, snapshot) {
        final unit = snapshot.data;
        return Scaffold(
          appBar: PhoneAppBar(
            title: unit?.code ?? ArUnits.title,
            subtitle: unit == null ? null : unitTypeLabel(unit.unitType),
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (unit != null && scope.canWrite)
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openUnitForm(context, unit: unit);
                    if (saved == true) _reload();
                  },
                ),
            ],
          ),
          body: Builder(
            builder: (context) {
              if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
              if (snapshot.hasError) {
                return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
              }
              if (unit == null) return const EmptyState(message: ArCommon.noResults);
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(child: Text(unit.code, style: Txt.h2)),
                            unitStatusBadge(unit.status),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          formatMoney(unit.priceMinor),
                          style: Txt.money.copyWith(fontSize: 22, color: Palette.brand),
                        ),
                        if (unit.statusChangedAt != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(
                              '${ArUnits.lastStatusChange}: ${formatDate(unit.statusChangedAt)}',
                              style: Txt.small.copyWith(fontSize: 10),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (scope.canWrite)
                    ActionRow(
                      actions: [
                        if (unit.status == 'available')
                          ActionItem(
                            label: ArRealEstate.navReservations,
                            icon: Icons.lock_clock_outlined,
                            color: Palette.amber,
                            onTap: () => _hold(unit),
                          ),
                      ],
                    ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      children: [
                        InfoRow(label: ArUnits.typeLabel, value: unitTypeLabel(unit.unitType)),
                        InfoRow(
                          label: ArUnits.areaLabel,
                          value: unit.areaSqm == null ? '—' : '${unit.areaSqm} ${ArUnits.areaSuffix}',
                        ),
                        InfoRow(label: ArUnits.floorLabel, value: unit.floor ?? '—'),
                        InfoRow(label: ArUnits.buildingLabel, value: unit.building ?? '—'),
                        InfoRow(label: ArUnits.bedroomsLabel, value: unit.bedrooms?.toString() ?? '—'),
                        InfoRow(label: ArUnits.bathroomsLabel, value: unit.bathrooms?.toString() ?? '—'),
                        InfoRow(label: ArUnits.notesLabel, value: unit.notes ?? '—'),
                      ],
                    ),
                  ),
                ],
              );
            },
          ),
        );
      },
    );
  }
}

/// Opens the unit editor and returns true when something was saved.
Future<bool?> openUnitForm(BuildContext context, {Unit? unit, String? projectId}) {
  return showAppSheet<bool>(
    context,
    title: unit == null ? ArUnits.newPageTitle : ArUnits.editPageTitle,
    builder: (_) => _UnitSheet(unit: unit, projectId: projectId),
  );
}

class _UnitSheet extends StatefulWidget {
  const _UnitSheet({this.unit, this.projectId});

  final Unit? unit;
  final String? projectId;

  @override
  State<_UnitSheet> createState() => _UnitSheetState();
}

class _UnitSheetState extends State<_UnitSheet> with ScopeLoader<_UnitSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _code;
  late final TextEditingController _price;
  late final TextEditingController _area;
  late final TextEditingController _bedrooms;
  late final TextEditingController _bathrooms;
  late final TextEditingController _floor;
  late final TextEditingController _building;
  late final TextEditingController _notes;
  late Future<List<Project>> _projects = Future.value(const <Project>[]);
  String _type = 'residential';
  String _status = 'available';
  String? _projectId;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final unit = widget.unit;
    _code = TextEditingController(text: unit?.code ?? '');
    _price = TextEditingController(text: moneyInput(unit?.priceMinor));
    _area = TextEditingController(text: unit?.areaSqm?.toString() ?? '');
    _bedrooms = TextEditingController(text: unit?.bedrooms?.toString() ?? '');
    _bathrooms = TextEditingController(text: unit?.bathrooms?.toString() ?? '');
    _floor = TextEditingController(text: unit?.floor ?? '');
    _building = TextEditingController(text: unit?.building ?? '');
    _notes = TextEditingController(text: unit?.notes ?? '');
    _type = unit?.unitType ?? 'residential';
    _status = unit?.status ?? 'available';
    _projectId = unit?.projectId ?? widget.projectId;
  }

  @override
  void onScopeReady() {
    setState(() { _projects = AppScope.read(context).api.projects(limit: 200); });
  }

  @override
  void dispose() {
    for (final controller in [_code, _price, _area, _bedrooms, _bathrooms, _floor, _building, _notes]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_projectId == null) {
      setState(() { _error = ArUnits.projectLabel; });
      return;
    }
    setState(() { _busy = true; });
    final api = AppScope.read(context).api;
    final patch = <String, dynamic>{
      'code': _code.text.trim(),
      'project_id': _projectId,
      'unit_type': _type,
      'status': _status,
      'price_minor': parseMoney(_price.text) ?? 0,
      'area_sqm': double.tryParse(_area.text.trim()),
      'bedrooms': int.tryParse(_bedrooms.text.trim()),
      'bathrooms': int.tryParse(_bathrooms.text.trim()),
      'floor': _floor.text.trim().isEmpty ? null : _floor.text.trim(),
      'building': _building.text.trim().isEmpty ? null : _building.text.trim(),
      'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
    };
    try {
      if (widget.unit == null) {
        await api.createUnit(patch);
      } else {
        await api.updateUnit(widget.unit!.id, patch);
      }
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = mapErrorToArabic(error);
      });
    }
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
          AppTextField(
            fieldKey: const Key('unit_code'),
            label: ArUnits.codeLabel,
            controller: _code,
            validator: (value) => (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
          ),
          FutureBuilder<List<Project>>(
            future: _projects,
            builder: (context, snapshot) {
              final projects = snapshot.data ?? const <Project>[];
              Project? selected;
              for (final project in projects) {
                if (project.id == _projectId) selected = project;
              }
              return AppPicker<Project>(
                label: ArUnits.projectLabel,
                value: selected,
                options: projects,
                allowClear: false,
                labelOf: (project) => project.name,
                onChanged: (project) => setState(() { _projectId = project?.id; }),
              );
            },
          ),
          AppPicker<String>(
            label: ArUnits.typeLabel,
            value: _type,
            allowClear: false,
            options: const ['residential', 'commercial', 'administrative'],
            labelOf: unitTypeLabel,
            onChanged: (value) => setState(() { _type = value ?? 'residential'; }),
          ),
          AppPicker<String>(
            label: ArUnits.statusLabel,
            value: _status,
            allowClear: false,
            options: const ['available', 'reserved', 'contracted', 'sold'],
            labelOf: unitStatusLabel,
            onChanged: (value) => setState(() { _status = value ?? 'available'; }),
          ),
          AppTextField(
            fieldKey: const Key('unit_price'),
            label: ArUnits.priceLabel,
            controller: _price,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            ltr: true,
            validator: (value) {
              final text = (value ?? '').trim();
              if (text.isEmpty) return ArValidation.required_;
              return parseMoney(text) == null ? ArValidation.invalidAmount : null;
            },
          ),
          Row(
            children: [
              Expanded(
                child: AppTextField(
                  label: ArUnits.areaLabel,
                  controller: _area,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  ltr: true,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: AppTextField(
                  label: ArUnits.bedroomsLabel,
                  controller: _bedrooms,
                  keyboardType: TextInputType.number,
                  ltr: true,
                ),
              ),
            ],
          ),
          Row(
            children: [
              Expanded(
                child: AppTextField(
                  label: ArUnits.bathroomsLabel,
                  controller: _bathrooms,
                  keyboardType: TextInputType.number,
                  ltr: true,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(child: AppTextField(label: ArUnits.floorLabel, controller: _floor)),
            ],
          ),
          AppTextField(label: ArUnits.buildingLabel, controller: _building),
          AppTextField(label: ArUnits.notesLabel, controller: _notes, maxLines: 2),
          SheetActions(
            onSubmit: _save,
            busy: _busy,
            onCancel: () => Navigator.of(context).pop(false),
          ),
        ],
      ),
    );
  }
}

/// Holding a unit for a customer, for a few hours, through the database's own function.
class _HoldSheet extends StatefulWidget {
  const _HoldSheet({required this.unit});

  final Unit unit;

  @override
  State<_HoldSheet> createState() => _HoldSheetState();
}

class _HoldSheetState extends State<_HoldSheet> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _note = TextEditingController();
  final _hours = TextEditingController(text: '48');
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _note.dispose();
    _hours.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final hours = int.tryParse(_hours.text.trim());
    if (hours == null || hours <= 0) {
      setState(() { _error = ArValidation.required_; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.createHold(
        unitId: widget.unit.id,
        hours: hours,
        customerName: _name.text.trim().isEmpty ? null : _name.text.trim(),
        customerPhone: _phone.text.trim().isEmpty ? null : _phone.text.trim(),
        note: _note.text.trim().isEmpty ? null : _note.text.trim(),
      ),
      success: ArCommon.toastCreated,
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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(_error!, style: Txt.small.copyWith(color: Palette.rose)),
          ),
        AppTextField(
          fieldKey: const Key('hold_name'),
          label: ArRealEstateReservations.customerLabel,
          controller: _name,
        ),
        AppTextField(
          label: ArRealEstateReservations.phoneLabel,
          controller: _phone,
          keyboardType: TextInputType.phone,
          ltr: true,
        ),
        AppTextField(
          fieldKey: const Key('hold_hours'),
          label: ArRealEstateReservations.durationLabel,
          controller: _hours,
          keyboardType: TextInputType.number,
          ltr: true,
        ),
        AppTextField(label: ArCommon.notes, controller: _note, maxLines: 2),
        SheetActions(
          onSubmit: _submit,
          busy: _busy,
          submitLabel: ArRealEstateReservations.saveButton,
          onCancel: () => Navigator.of(context).pop(false),
        ),
      ],
    );
  }
}
