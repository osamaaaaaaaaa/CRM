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
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../shell.dart';
import 'units_screen.dart';

/// The projects a real-estate tenant sells from, each with the state of its units.
class ProjectsScreen extends StatefulWidget {
  const ProjectsScreen({super.key});

  @override
  State<ProjectsScreen> createState() => _ProjectsScreenState();
}

class _ProjectsScreenState extends State<ProjectsScreen> with ScopeLoader<ProjectsScreen> {
  late Future<({List<Project> projects, Map<String, ProjectUnitStats> stats})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({List<Project> projects, Map<String, ProjectUnitStats> stats})> _load() async {
    final api = AppScope.read(context).api;
    final projects = await api.projects(limit: 200);
    Map<String, ProjectUnitStats> stats = const {};
    if (projects.isNotEmpty) {
      try {
        final rows = await api.projectUnitStats(projects.map((p) => p.id).toList());
        stats = {for (final row in rows) row.projectId: row};
      } catch (_) {
        // The counts are context; the list is still the projects.
      }
    }
    return (projects: projects, stats: stats);
  }

  void _reload() => setState(() { _future = _load(); });

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(ArProjects.title, style: Txt.h2),
            Text(ArProjects.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('projects_add'),
              onPressed: () async {
                final saved = await openProjectForm(context);
                if (saved == true) _reload();
              },
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArProjects.addButton,
            ),
        ],
      ),
      body: FutureBuilder<({List<Project> projects, Map<String, ProjectUnitStats> stats})>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
          if (snapshot.hasError) {
            return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
          }
          final data = snapshot.data!;
          if (data.projects.isEmpty) {
            return EmptyState(message: ArProjects.empty);
          }
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              for (final project in data.projects)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: AppCard(
                    padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => ProjectDetailScreen(projectId: project.id),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            InitialAvatar(name: project.name, color: Palette.brand),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    project.name,
                                    style: Txt.bodyStrong,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  Text(
                                    [project.developer, project.location]
                                        .whereType<String>()
                                        .join(' · '),
                                    style: Txt.small.copyWith(fontSize: 10.5),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ],
                              ),
                            ),
                            Text(
                              '${data.stats[project.id]?.total ?? 0} ${ArProjects.unitsInProjectCount}',
                              style: Txt.small.copyWith(fontSize: 10),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            _stat(ArUnitsStatuses.available, data.stats[project.id]?.available ?? 0, Palette.accent),
                            const SizedBox(width: 6),
                            _stat(ArUnitsStatuses.reserved, data.stats[project.id]?.reserved ?? 0, Palette.amber),
                            const SizedBox(width: 6),
                            _stat(ArUnitsStatuses.contracted, data.stats[project.id]?.contracted ?? 0, Palette.brand),
                            const SizedBox(width: 6),
                            _stat(ArUnitsStatuses.sold, data.stats[project.id]?.sold ?? 0, Palette.slate),
                          ],
                        ),
                        if (data.stats[project.id]?.minPriceMinor != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              '${ArProjects.priceRangeLabel}: '
                              '${formatMoney(data.stats[project.id]!.minPriceMinor)} — '
                              '${formatMoney(data.stats[project.id]!.maxPriceMinor)}',
                              style: Txt.small.copyWith(fontSize: 10),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
            ],
          );
        },
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () async {
                final saved = await openProjectForm(context);
                if (saved == true) _reload();
              },
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArProjects.addButton, style: Txt.button),
            )
          : null,
    );
  }

  Widget _stat(String label, int count, Color color) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 4),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.10),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Column(
          children: [
            Text('$count', style: Txt.smallStrong.copyWith(color: color, fontSize: 12)),
            Text(label, style: Txt.small.copyWith(fontSize: 8.5), maxLines: 1),
          ],
        ),
      ),
    );
  }
}

/// One project: its numbers, and the units that make them up.
class ProjectDetailScreen extends StatefulWidget {
  const ProjectDetailScreen({super.key, required this.projectId});

  final String projectId;

  @override
  State<ProjectDetailScreen> createState() => _ProjectDetailScreenState();
}

class _ProjectDetailScreenState extends State<ProjectDetailScreen>
    with ScopeLoader<ProjectDetailScreen> {
  late Future<({Project? project, ProjectUnitStats? stats, List<Unit> units})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({Project? project, ProjectUnitStats? stats, List<Unit> units})> _load() async {
    final api = AppScope.read(context).api;
    final project = await api.project(widget.projectId);
    final results = await Future.wait([
      api.projectUnitStats([widget.projectId]),
      api.unitsPage(UnitsQuery(projectId: widget.projectId, pageSize: 100)),
    ]);
    final stats = (results[0] as List<ProjectUnitStats>).isEmpty
        ? null
        : (results[0] as List<ProjectUnitStats>).first;
    return (project: project, stats: stats, units: (results[1] as Paged<Unit>).rows);
  }

  void _reload() => setState(() { _future = _load(); });

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<({Project? project, ProjectUnitStats? stats, List<Unit> units})>(
      future: _future,
      builder: (context, snapshot) {
        final data = snapshot.data;
        final project = data?.project;
        return Scaffold(
          appBar: PhoneAppBar(
            title: project?.name ?? ArProjects.title,
            subtitle: project?.location ?? ArProjects.subtitle,
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (project != null && scope.canWrite)
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openProjectForm(context, project: project);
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
              if (project == null) return const EmptyState(message: ArProjects.empty);
              final stats = data!.stats;
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  AppCard(
                    child: Column(
                      children: [
                        InfoRow(label: ArProjects.developerLabel, value: project.developer ?? '—'),
                        InfoRow(label: ArProjects.locationLabel, value: project.location ?? '—'),
                        InfoRow(label: ArProjects.startDateLabel, value: formatDate(project.startDate)),
                        InfoRow(
                          label: ArProjects.unitsCountLabel,
                          value: '${stats?.total ?? 0}',
                        ),
                        if (stats?.minPriceMinor != null)
                          InfoRow(
                            label: ArProjects.priceRangeLabel,
                            value:
                                '${formatMoney(stats!.minPriceMinor)} — ${formatMoney(stats.maxPriceMinor)}',
                          ),
                      ],
                    ),
                  ),
                  if (project.description != null && project.description!.trim().isNotEmpty) ...[
                    const SizedBox(height: 12),
                    AppCard(child: Text(project.description!, style: Txt.body)),
                  ],
                  const SizedBox(height: 16),
                  SectionTitle(title: ArProjects.unitsTabTitle),
                  if (data.units.isEmpty)
                    AppCard(child: const InlineEmpty(message: ArProjects.noUnitsInProject))
                  else
                    for (final unit in data.units)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: AppCard(
                          padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                          onTap: () => Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => UnitDetailScreen(unitId: unit.id),
                            ),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(unit.code, style: Txt.bodyStrong),
                                    Text(
                                      '${unitTypeLabel(unit.unitType)}'
                                      '${unit.areaSqm == null ? '' : ' · ${unit.areaSqm} ${ArUnits.areaSuffix}'}',
                                      style: Txt.small.copyWith(fontSize: 10.5),
                                    ),
                                  ],
                                ),
                              ),
                              Text(
                                formatMoney(unit.priceMinor),
                                style: Txt.smallStrong.copyWith(color: Palette.brand),
                              ),
                              const SizedBox(width: 8),
                              unitStatusBadge(unit.status),
                            ],
                          ),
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

/// Opens the project editor and returns true when something was saved.
Future<bool?> openProjectForm(BuildContext context, {Project? project}) {
  return showAppSheet<bool>(
    context,
    title: project == null ? ArProjects.newPageTitle : ArProjects.editPageTitle,
    builder: (_) => _ProjectSheet(project: project),
  );
}

class _ProjectSheet extends StatefulWidget {
  const _ProjectSheet({this.project});

  final Project? project;

  @override
  State<_ProjectSheet> createState() => _ProjectSheetState();
}

class _ProjectSheetState extends State<_ProjectSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _developer;
  late final TextEditingController _location;
  late final TextEditingController _description;
  String? _startDate;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(text: widget.project?.name ?? '');
    _developer = TextEditingController(text: widget.project?.developer ?? '');
    _location = TextEditingController(text: widget.project?.location ?? '');
    _description = TextEditingController(text: widget.project?.description ?? '');
    _startDate = widget.project?.startDate;
  }

  @override
  void dispose() {
    _name.dispose();
    _developer.dispose();
    _location.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() { _busy = true; });
    final api = AppScope.read(context).api;
    final patch = <String, dynamic>{
      'name': _name.text.trim(),
      'developer': _developer.text.trim().isEmpty ? null : _developer.text.trim(),
      'location': _location.text.trim().isEmpty ? null : _location.text.trim(),
      'description': _description.text.trim().isEmpty ? null : _description.text.trim(),
      'start_date': _startDate,
    };
    try {
      if (widget.project == null) {
        await api.createProject(patch);
      } else {
        await api.updateProject(widget.project!.id, patch);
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
            fieldKey: const Key('project_name'),
            label: ArProjects.nameLabel,
            controller: _name,
            validator: (value) => (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
          ),
          AppTextField(label: ArProjects.developerLabel, controller: _developer),
          AppTextField(label: ArProjects.locationLabel, controller: _location),
          AppDateField(
            label: ArProjects.startDateLabel,
            value: _startDate,
            onChanged: (value) => setState(() { _startDate = value; }),
          ),
          AppTextField(label: ArProjects.descriptionLabel, controller: _description, maxLines: 3),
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
