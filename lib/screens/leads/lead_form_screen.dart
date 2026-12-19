import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';

/// Opens the lead editor and returns true when something was saved.
Future<bool?> openLeadForm(BuildContext context, {Lead? lead}) {
  return Navigator.of(context).push<bool>(
    MaterialPageRoute<bool>(builder: (_) => LeadFormScreen(lead: lead)),
  );
}

/// Adding or editing a lead, on one page of fields grouped the way the web groups them.
///
/// The three fields the database insists on are checked here first, so a save that would be
/// refused never leaves the phone; everything else is whatever the person typed.
class LeadFormScreen extends StatefulWidget {
  const LeadFormScreen({super.key, this.lead});

  final Lead? lead;

  @override
  State<LeadFormScreen> createState() => _LeadFormScreenState();
}

class _LeadFormScreenState extends State<LeadFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _company;
  late final TextEditingController _jobTitle;
  late final TextEditingController _phone;
  late final TextEditingController _whatsapp;
  late final TextEditingController _email;
  late final TextEditingController _amount;
  late final TextEditingController _notes;
  String? _city;
  String? _source;
  String _status = 'new';
  String _priority = 'medium';
  String? _followUp;
  bool _busy = false;
  String? _error;

  bool get _isEdit => widget.lead != null;

  @override
  void initState() {
    super.initState();
    final lead = widget.lead;
    _name = TextEditingController(text: lead?.name ?? '');
    _company = TextEditingController(text: lead?.companyName ?? '');
    _jobTitle = TextEditingController(text: lead?.jobTitle ?? '');
    _phone = TextEditingController(text: lead?.phone ?? '');
    _whatsapp = TextEditingController(text: lead?.whatsapp ?? '');
    _email = TextEditingController(text: lead?.email ?? '');
    _amount = TextEditingController(text: moneyInput(lead?.amountMinor));
    _notes = TextEditingController(text: lead?.notes ?? '');
    _city = lead?.city;
    _source = lead?.source;
    _status = lead?.status ?? 'new';
    _priority = lead?.priority ?? 'medium';
    _followUp = lead?.nextFollowUpAt;
  }

  @override
  void dispose() {
    for (final controller in [_name, _company, _jobTitle, _phone, _whatsapp, _email, _amount, _notes]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final scope = AppScope.of(context);
    final patch = <String, dynamic>{
      'name': _name.text.trim(),
      'company_name': _emptyToNull(_company.text),
      'job_title': _emptyToNull(_jobTitle.text),
      'phone': _emptyToNull(_phone.text),
      'whatsapp': _emptyToNull(_whatsapp.text),
      'email': _emptyToNull(_email.text),
      'city': _city,
      'source': _source,
      'status': _status,
      'priority': _priority,
      'amount_minor': parseMoney(_amount.text),
      'next_follow_up_at': _followUp,
      'notes': _emptyToNull(_notes.text),
    };
    setState(() { _busy = true; });
    try {
      if (_isEdit) {
        await scope.api.updateLead(widget.lead!.id, patch);
      } else {
        await scope.api.createLead(patch);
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

  static String? _emptyToNull(String value) {
    final trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.arrow_forward_rounded, size: 20),
          tooltip: ArCommon.back,
        ),
        title: Text(_isEdit ? ArLeads.editPageTitle : ArLeads.newPageTitle, style: Txt.h2),
        actions: [
          TextButton(
            key: const Key('lead_form_save_top'),
            onPressed: _busy ? null : _save,
            child: Text(ArLeads.saveButton, style: Txt.button.copyWith(color: Palette.brand)),
          ),
        ],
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
              title: ArLeads.sectionBasic,
              children: [
                AppTextField(
                  fieldKey: const Key('lead_name'),
                  label: ArLeads.nameLabel,
                  controller: _name,
                  validator: (value) =>
                      (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                ),
                AppTextField(
                  fieldKey: const Key('lead_company'),
                  label: ArLeads.companyNameLabel,
                  controller: _company,
                ),
                AppTextField(
                  fieldKey: const Key('lead_job'),
                  label: ArLeads.jobTitleLabel,
                  controller: _jobTitle,
                ),
              ],
            ),
            FormSection(
              title: ArLeads.sectionContact,
              children: [
                AppTextField(
                  fieldKey: const Key('lead_phone'),
                  label: ArLeads.phoneLabel,
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  ltr: true,
                ),
                AppTextField(
                  label: ArLeads.whatsappLabel,
                  controller: _whatsapp,
                  keyboardType: TextInputType.phone,
                  ltr: true,
                ),
                AppTextField(
                  fieldKey: const Key('lead_email'),
                  label: ArLeads.emailLabel,
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  ltr: true,
                  validator: (value) {
                    final text = (value ?? '').trim();
                    if (text.isEmpty) return null;
                    return text.contains('@') ? null : ArValidation.invalidEmail;
                  },
                ),
                AppPicker<String>(
                  label: ArLeads.cityLabel,
                  value: _city,
                  options: _cityKeys,
                  labelOf: (key) => _cities[key] ?? key,
                  onChanged: (value) => setState(() { _city = value; }),
                ),
              ],
            ),
            FormSection(
              title: ArLeads.sectionQualification,
              children: [
                AppPicker<String>(
                  keyValue: const Key('lead_status'),
                  label: ArLeads.statusLabel,
                  value: _status,
                  allowClear: false,
                  options: const ['new', 'contacted', 'qualified', 'won', 'lost'],
                  labelOf: _statusLabel,
                  onChanged: (value) => setState(() { _status = value ?? 'new'; }),
                ),
                AppPicker<String>(
                  label: ArLeads.sourceLabel,
                  value: _source,
                  options: _sourceKeys,
                  labelOf: (key) => _sources[key] ?? key,
                  onChanged: (value) => setState(() { _source = value; }),
                ),
                AppPicker<String>(
                  label: ArLeads.priorityLabel,
                  value: _priority,
                  allowClear: false,
                  options: const ['high', 'medium', 'low'],
                  labelOf: _priorityLabel,
                  onChanged: (value) => setState(() { _priority = value ?? 'medium'; }),
                ),
                AppTextField(
                  fieldKey: const Key('lead_amount'),
                  label: ArLeads.expectedAmountLabel,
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
                AppDateField(
                  label: ArLeads.nextFollowUpLabel,
                  value: _followUp,
                  onChanged: (value) => setState(
                    () => _followUp = value == null ? null : '${value}T09:00:00',
                  ),
                ),
                AppTextField(
                  label: ArLeads.notesLabel,
                  controller: _notes,
                  maxLines: 4,
                ),
              ],
            ),
            const SizedBox(height: 8),
            FilledButton(
              key: const Key('lead_form_save'),
              onPressed: _busy ? null : _save,
              child: _busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : Text(ArLeads.saveButton),
            ),
          ],
        ),
      ),
    );
  }
}

const List<String> _cityKeys = [
  'cairo',
  'giza',
  'alexandria',
  'mansoura',
  'tanta',
  'tenth_ramadan',
  'sixth_october',
  'new_cairo',
  'assuit',
  'aswan',
  'other',
];

const Map<String, String> _cities = {
  'cairo': ArCommonCities.cairo,
  'giza': ArCommonCities.giza,
  'alexandria': ArCommonCities.alexandria,
  'mansoura': ArCommonCities.mansoura,
  'tanta': ArCommonCities.tanta,
  'tenth_ramadan': ArCommonCities.tenth_ramadan,
  'sixth_october': ArCommonCities.sixth_october,
  'new_cairo': ArCommonCities.new_cairo,
  'assuit': ArCommonCities.assuit,
  'aswan': ArCommonCities.aswan,
  'other': ArCommonCities.other,
};

const List<String> _sourceKeys = [
  'facebook',
  'whatsapp',
  'website',
  'referral',
  'cold_call',
  'exhibition',
  'other',
];

const Map<String, String> _sources = {
  'facebook': ArCommonSources.facebook,
  'whatsapp': ArCommonSources.whatsapp,
  'website': ArCommonSources.website,
  'referral': ArCommonSources.referral,
  'cold_call': ArCommonSources.cold_call,
  'exhibition': ArCommonSources.exhibition,
  'other': ArCommonSources.other,
};

String _statusLabel(String key) {
  switch (key) {
    case 'new':
      return ArLeadsStatuses.new_;
    case 'contacted':
      return ArLeadsStatuses.contacted;
    case 'qualified':
      return ArLeadsStatuses.qualified;
    case 'won':
      return ArLeadsStatuses.won;
    case 'lost':
      return ArLeadsStatuses.lost;
    default:
      return key;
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
