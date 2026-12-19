import 'package:flutter/material.dart';

import '../../core/format.dart';
import '../../data/models.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';

/// The sheet that adds a task or a note against whatever record is open. It is the same sheet
/// on a lead, a deal, a contact, a company and the activities screen, so the fields read the
/// same everywhere.
Future<bool> openActivityForm(
  BuildContext context, {
  String? leadId,
  String? dealId,
  String? contactId,
  String? companyId,
}) async {
  final result = await showAppSheet<bool>(
    context,
    title: ArActivities.newPageTitle,
    builder: (sheetContext) => _ActivityForm(
      leadId: leadId,
      dealId: dealId,
      contactId: contactId,
      companyId: companyId,
    ),
  );
  return result ?? false;
}

class _ActivityForm extends StatefulWidget {
  const _ActivityForm({this.leadId, this.dealId, this.contactId, this.companyId});

  final String? leadId;
  final String? dealId;
  final String? contactId;
  final String? companyId;

  @override
  State<_ActivityForm> createState() => _ActivityFormState();
}

class _ActivityFormState extends State<_ActivityForm> {
  final _formKey = GlobalKey<FormState>();
  final _subject = TextEditingController();
  final _description = TextEditingController();
  String _kind = 'task';
  String _priority = 'medium';
  String? _dueDate;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _subject.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() { _busy = true; });
    final api = AppScope.of(context).api;
    final ok = await runWrite(
      context,
      () => api.createActivity({
        'kind': _kind,
        'subject': _subject.text.trim(),
        'description': _description.text.trim().isEmpty ? null : _description.text.trim(),
        'due_at': _dueDate == null ? null : '${_dueDate!}T09:00:00',
        'priority': _priority,
        'lead_id': widget.leadId,
        'deal_id': widget.dealId,
        'contact_id': widget.contactId,
        'company_id': widget.companyId,
      }),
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
          AppPicker<String>(
            keyValue: const Key('activity_kind'),
            label: ArActivities.kindLabel,
            value: _kind,
            allowClear: false,
            options: const ['task', 'call', 'whatsapp', 'meeting', 'email', 'note'],
            labelOf: _kindLabel,
            onChanged: (value) => setState(() { _kind = value ?? 'task'; }),
          ),
          AppTextField(
            fieldKey: const Key('activity_subject'),
            label: ArActivities.subjectLabel,
            controller: _subject,
            validator: (value) => (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
          ),
          AppTextField(
            label: ArActivities.descriptionLabel,
            controller: _description,
            maxLines: 3,
          ),
          AppDateField(
            key: const Key('activity_due'),
            label: ArActivities.dueAtLabel,
            value: _dueDate,
            onChanged: (value) => setState(() { _dueDate = value; }),
          ),
          AppPicker<String>(
            label: ArActivities.priorityLabel,
            value: _priority,
            allowClear: false,
            options: const ['high', 'medium', 'low'],
            labelOf: _priorityLabel,
            onChanged: (value) => setState(() { _priority = value ?? 'medium'; }),
          ),
          SheetActions(
            onSubmit: _save,
            busy: _busy,
            submitLabel: ArCommon.save,
            onCancel: () => Navigator.of(context).pop(false),
          ),
        ],
      ),
    );
  }
}

String _kindLabel(String key) {
  switch (key) {
    case 'call':
      return ArActivitiesKinds.call;
    case 'whatsapp':
      return ArActivitiesKinds.whatsapp;
    case 'meeting':
      return ArActivitiesKinds.meeting;
    case 'email':
      return ArActivitiesKinds.email;
    case 'note':
      return ArActivitiesKinds.note;
    default:
      return ArActivitiesKinds.task;
  }
}

String _priorityLabel(String key) {
  switch (key) {
    case 'high':
      return ArCommonPriorities.high;
    case 'low':
      return ArCommonPriorities.low;
    default:
      return ArCommonPriorities.medium;
  }
}

/// A record's timeline: the tasks, calls and notes that hang off it, newest first.
class ActivityTimeline extends StatelessWidget {
  const ActivityTimeline({super.key, required this.activities, this.onComplete});

  final List<Activity> activities;
  final Future<void> Function(String id)? onComplete;

  @override
  Widget build(BuildContext context) {
    if (activities.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 16),
        child: Center(child: Text(ArLeads.logSubtitle, style: Txt.small)),
      );
    }
    return Column(
      children: [
        for (final activity in activities)
          Builder(
            builder: (context) {
              final done = activity.completedAt != null;
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 7),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(
                        color: done ? Palette.accentSoft : Palette.brandLight,
                        borderRadius: BorderRadius.circular(9),
                      ),
                      child: Icon(
                        done ? Icons.check_rounded : Icons.pending_outlined,
                        size: 16,
                        color: done ? Palette.accent : Palette.brand,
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
                          ),
                          const SizedBox(height: 1),
                          Text(
                            [
                              formatDate(activity.dueAt ?? activity.createdAt),
                              _kindLabel(activity.kind),
                            ].join(' · '),
                            style: Txt.small.copyWith(fontSize: 10.5),
                          ),
                          if (activity.description != null &&
                              activity.description!.toString().trim().isNotEmpty)
                            Padding(
                              padding: const EdgeInsets.only(top: 3),
                              child: Text(
                                activity.description!,
                                style: Txt.small.copyWith(fontSize: 11),
                                maxLines: 3,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (!done && onComplete != null)
                      IconButton(
                        onPressed: () => onComplete!(activity.id),
                        icon: const Icon(Icons.check_circle_outline_rounded, size: 19),
                        color: Palette.muted,
                        tooltip: ArActivities.markCompletedLabel,
                        visualDensity: VisualDensity.compact,
                      ),
                  ],
                ),
              );
            },
          ),
      ],
    );
  }
}
