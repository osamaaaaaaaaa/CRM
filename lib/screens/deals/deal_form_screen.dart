import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';

/// Opens the deal editor and returns true when something was saved.
Future<bool?> openDealForm(BuildContext context, {Deal? deal, String? stageId}) {
  return Navigator.of(context).push<bool>(
    MaterialPageRoute<bool>(builder: (_) => DealFormScreen(deal: deal, stageId: stageId)),
  );
}

/// Adding or editing a deal. The stage is a picker, not a drag: a form that has never been
/// saved has nothing on the board to drag.
class DealFormScreen extends StatefulWidget {
  const DealFormScreen({super.key, this.deal, this.stageId});

  final Deal? deal;
  final String? stageId;

  @override
  State<DealFormScreen> createState() => _DealFormScreenState();
}

class _DealFormScreenState extends State<DealFormScreen> with ScopeLoader<DealFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _title;
  late final TextEditingController _amount;
  late final TextEditingController _notes;
  late Future<List<Stage>> _stages = Future.value(const <Stage>[]);
  late Future<List<Company>> _companies = Future.value(const <Company>[]);
  String? _stageId;
  String? _companyId;
  String _priority = 'medium';
  String? _expectedClose;
  bool _busy = false;
  String? _error;

  bool get _isEdit => widget.deal != null;

  @override
  void initState() {
    super.initState();
    final deal = widget.deal;
    _title = TextEditingController(text: deal?.title ?? '');
    _amount = TextEditingController(text: moneyInput(deal?.amountMinor));
    _notes = TextEditingController(text: deal?.notes ?? '');
    _stageId = deal?.stageId ?? widget.stageId;
    _companyId = deal?.companyId;
    _priority = deal?.priority ?? 'medium';
    _expectedClose = deal?.expectedCloseDate;
  }

  @override
  void onScopeReady() {
    final api = AppScope.read(context).api;
    setState(() {
      _stages = api.stages();
      _companies = api.companies(limit: 200);
    });
  }

  @override
  void dispose() {
    _title.dispose();
    _amount.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save(List<Stage> stages) async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final scope = AppScope.of(context);
    final stageId = _stageId ?? (stages.isEmpty ? null : stages.first.id);
    if (stageId == null) {
      setState(() { _error = ArDeals.stageLabel; });
      return;
    }
    final patch = <String, dynamic>{
      'title': _title.text.trim(),
      'amount_minor': parseMoney(_amount.text) ?? 0,
      'stage_id': stageId,
      'priority': _priority,
      'company_id': _companyId,
      'expected_close_date': _expectedClose,
      'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
    };
    setState(() { _busy = true; });
    try {
      if (_isEdit) {
        await scope.api.updateDeal(widget.deal!.id, patch);
      } else {
        await scope.api.createDeal(patch);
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
    return FutureBuilder<List<Stage>>(
      future: _stages,
      builder: (context, stagesSnapshot) {
        final stages = stagesSnapshot.data ?? const <Stage>[];
        return Scaffold(
          appBar: AppBar(
            leading: IconButton(
              onPressed: () => Navigator.of(context).pop(),
              icon: const Icon(Icons.arrow_forward_rounded, size: 20),
              tooltip: ArCommon.back,
            ),
            title: Text(_isEdit ? ArDeals.editPageTitle : ArDeals.newPageTitle, style: Txt.h2),
          ),
          body: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
              children: [
                if (_error != null) ...[
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    decoration: BoxDecoration(
                      color: Palette.roseSoft,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(_error!, style: Txt.small.copyWith(color: Palette.rose)),
                  ),
                  const SizedBox(height: 12),
                ],
                FormSection(
                  title: ArDeals.sectionCore,
                  children: [
                    AppTextField(
                      fieldKey: const Key('deal_title'),
                      label: ArDeals.titleLabel,
                      controller: _title,
                      validator: (value) =>
                          (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                    ),
                    AppTextField(
                      fieldKey: const Key('deal_amount'),
                      label: ArDeals.amountLabel,
                      controller: _amount,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      ltr: true,
                      hint: '0',
                      validator: (value) {
                        final text = (value ?? '').trim();
                        if (text.isEmpty) return null;
                        return parseMoney(text) == null ? ArValidation.invalidAmount : null;
                      },
                    ),
                    AppPicker<Stage>(
                      keyValue: const Key('deal_stage'),
                      label: ArDeals.stageLabel,
                      value: stages.where((stage) => stage.id == _stageId).isEmpty
                          ? null
                          : stages.firstWhere((stage) => stage.id == _stageId),
                      options: stages,
                      allowClear: false,
                      labelOf: (stage) => stage.name,
                      onChanged: (stage) => setState(() { _stageId = stage?.id; }),
                    ),
                    AppPicker<String>(
                      label: ArDeals.priorityLabel,
                      value: _priority,
                      allowClear: false,
                      options: const ['high', 'medium', 'low'],
                      labelOf: _priorityLabel,
                      onChanged: (value) => setState(() { _priority = value ?? 'medium'; }),
                    ),
                  ],
                ),
                FormSection(
                  title: ArDeals.sectionLinks,
                  children: [
                    FutureBuilder<List<Company>>(
                      future: _companies,
                      builder: (context, companiesSnapshot) {
                        final companies = companiesSnapshot.data ?? const <Company>[];
                        return AppPicker<Company>(
                          label: ArDeals.companyLabel,
                          value: companies.where((company) => company.id == _companyId).isEmpty
                              ? null
                              : companies.firstWhere((company) => company.id == _companyId),
                          options: companies,
                          labelOf: (company) => company.name,
                          onChanged: (company) => setState(() { _companyId = company?.id; }),
                        );
                      },
                    ),
                  ],
                ),
                FormSection(
                  title: ArDeals.sectionSchedule,
                  children: [
                    AppDateField(
                      key: const Key('deal_close_date'),
                      label: ArDeals.expectedCloseLabel,
                      value: _expectedClose,
                      onChanged: (value) => setState(() { _expectedClose = value; }),
                    ),
                    AppTextField(label: ArDeals.notesLabel, controller: _notes, maxLines: 4),
                  ],
                ),
                const SizedBox(height: 8),
                FilledButton(
                  key: const Key('deal_form_save'),
                  onPressed: _busy ? null : () => _save(stages),
                  child: _busy
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                        )
                      : Text(ArCommon.save),
                ),
              ],
            ),
          ),
        );
      },
    );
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
