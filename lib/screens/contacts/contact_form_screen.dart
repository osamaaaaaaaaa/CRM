import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';

/// Opens the contact editor and returns true when something was saved.
Future<bool?> openContactForm(BuildContext context, {Contact? contact}) {
  return Navigator.of(context).push<bool>(
    MaterialPageRoute<bool>(builder: (_) => ContactFormScreen(contact: contact)),
  );
}

/// Adding or editing a contact: who they are, how to reach them, and which company they are at.
class ContactFormScreen extends StatefulWidget {
  const ContactFormScreen({super.key, this.contact, this.companyId});

  final Contact? contact;
  final String? companyId;

  @override
  State<ContactFormScreen> createState() => _ContactFormScreenState();
}

class _ContactFormScreenState extends State<ContactFormScreen>
    with ScopeLoader<ContactFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _jobTitle;
  late final TextEditingController _phone;
  late final TextEditingController _whatsapp;
  late final TextEditingController _email;
  late final TextEditingController _notes;
  late Future<List<Company>> _companies = Future.value(const <Company>[]);
  String? _companyId;
  String? _city;
  String? _source;
  bool _busy = false;
  String? _error;

  bool get _isEdit => widget.contact != null;

  @override
  void onScopeReady() {
    setState(() { _companies = AppScope.read(context).api.companies(limit: 200); });
  }

  @override
  void initState() {
    super.initState();
    final contact = widget.contact;
    _name = TextEditingController(text: contact?.name ?? '');
    _jobTitle = TextEditingController(text: contact?.jobTitle ?? '');
    _phone = TextEditingController(text: contact?.phone ?? '');
    _whatsapp = TextEditingController(text: contact?.whatsapp ?? '');
    _email = TextEditingController(text: contact?.email ?? '');
    _notes = TextEditingController(text: contact?.notes ?? '');
    _companyId = contact?.companyId ?? widget.companyId;
    _city = contact?.city;
    _source = contact?.source;
  }

  @override
  void dispose() {
    for (final controller in [_name, _jobTitle, _phone, _whatsapp, _email, _notes]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final scope = AppScope.read(context);
    final patch = <String, dynamic>{
      'name': _name.text.trim(),
      'company_id': _companyId,
      'job_title': _trimmed(_jobTitle.text),
      'phone': _trimmed(_phone.text),
      'whatsapp': _trimmed(_whatsapp.text),
      'email': _trimmed(_email.text),
      'city': _city,
      'source': _source,
      'notes': _trimmed(_notes.text),
    };
    setState(() { _busy = true; });
    try {
      if (_isEdit) {
        await scope.api.updateContact(widget.contact!.id, patch);
      } else {
        await scope.api.createContact(patch);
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

  static String? _trimmed(String value) {
    final text = value.trim();
    return text.isEmpty ? null : text;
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
        title: Text(_isEdit ? ArContacts.editPageTitle : ArContacts.newPageTitle, style: Txt.h2),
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
              title: ArContacts.sectionIdentity,
              children: [
                AppTextField(
                  fieldKey: const Key('contact_name'),
                  label: ArContacts.nameLabel,
                  controller: _name,
                  validator: (value) =>
                      (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                ),
                FutureBuilder<List<Company>>(
                  future: _companies,
                  builder: (context, snapshot) {
                    final companies = snapshot.data ?? const <Company>[];
                    Company? selected;
                    for (final company in companies) {
                      if (company.id == _companyId) selected = company;
                    }
                    return AppPicker<Company>(
                      label: ArContacts.companyLabel,
                      value: selected,
                      options: companies,
                      labelOf: (company) => company.name,
                      onChanged: (company) => setState(() { _companyId = company?.id; }),
                    );
                  },
                ),
                AppTextField(label: ArContacts.jobTitleLabel, controller: _jobTitle),
              ],
            ),
            FormSection(
              title: ArContacts.sectionChannels,
              children: [
                AppTextField(
                  fieldKey: const Key('contact_phone'),
                  label: ArContacts.phoneLabel,
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  ltr: true,
                ),
                AppTextField(
                  label: ArContacts.whatsappLabel,
                  controller: _whatsapp,
                  keyboardType: TextInputType.phone,
                  ltr: true,
                ),
                AppTextField(
                  label: ArContacts.emailLabel,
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
                  label: ArContacts.cityLabel,
                  value: _city,
                  options: const [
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
                  ],
                  labelOf: cityLabel,
                  onChanged: (value) => setState(() { _city = value; }),
                ),
              ],
            ),
            FormSection(
              title: ArContacts.sectionNotes,
              children: [
                AppTextField(label: ArContacts.notesLabel, controller: _notes, maxLines: 4),
              ],
            ),
            const SizedBox(height: 8),
            FilledButton(
              key: const Key('contact_form_save'),
              onPressed: _busy ? null : _save,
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
  }
}

String cityLabel(String key) {
  switch (key) {
    case 'cairo':
      return ArCommonCities.cairo;
    case 'giza':
      return ArCommonCities.giza;
    case 'alexandria':
      return ArCommonCities.alexandria;
    case 'mansoura':
      return ArCommonCities.mansoura;
    case 'tanta':
      return ArCommonCities.tanta;
    case 'tenth_ramadan':
      return ArCommonCities.tenth_ramadan;
    case 'sixth_october':
      return ArCommonCities.sixth_october;
    case 'new_cairo':
      return ArCommonCities.new_cairo;
    case 'assuit':
      return ArCommonCities.assuit;
    case 'aswan':
      return ArCommonCities.aswan;
    default:
      return ArCommonCities.other;
  }
}
