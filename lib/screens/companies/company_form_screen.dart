import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../contacts/contact_form_screen.dart';

/// Opens the company editor and returns true when something was saved.
Future<bool?> openCompanyForm(BuildContext context, {Company? company}) {
  return Navigator.of(context).push<bool>(
    MaterialPageRoute<bool>(builder: (_) => CompanyFormScreen(company: company)),
  );
}

/// Adding or editing a company: the profile, the legal numbers an invoice needs, and where it is.
class CompanyFormScreen extends StatefulWidget {
  const CompanyFormScreen({super.key, this.company});

  final Company? company;

  @override
  State<CompanyFormScreen> createState() => _CompanyFormScreenState();
}

class _CompanyFormScreenState extends State<CompanyFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _phone;
  late final TextEditingController _website;
  late final TextEditingController _taxNumber;
  late final TextEditingController _commercialRegister;
  late final TextEditingController _address;
  late final TextEditingController _notes;
  late final TextEditingController _employees;
  late final TextEditingController _annualRevenue;
  String? _industry;
  String? _city;
  bool _busy = false;
  String? _error;

  bool get _isEdit => widget.company != null;

  @override
  void initState() {
    super.initState();
    final company = widget.company;
    _name = TextEditingController(text: company?.name ?? '');
    _phone = TextEditingController(text: company?.phone ?? '');
    _website = TextEditingController(text: company?.website ?? '');
    _taxNumber = TextEditingController(text: company?.taxNumber ?? '');
    _commercialRegister = TextEditingController(text: company?.commercialRegister ?? '');
    _address = TextEditingController(text: company?.address ?? '');
    _notes = TextEditingController(text: company?.notes ?? '');
    _employees = TextEditingController(text: company?.employeesCount?.toString() ?? '');
    _annualRevenue = TextEditingController(text: moneyInput(company?.annualRevenueMinor));
    _industry = company?.industry;
    _city = company?.city;
  }

  @override
  void dispose() {
    for (final controller in [
      _name,
      _phone,
      _website,
      _taxNumber,
      _commercialRegister,
      _address,
      _notes,
      _employees,
      _annualRevenue,
    ]) {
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
      'industry': _industry,
      'city': _city,
      'phone': _trim(_phone.text),
      'website': _trim(_website.text),
      'tax_number': _trim(_taxNumber.text),
      'commercial_register': _trim(_commercialRegister.text),
      'address': _trim(_address.text),
      'notes': _trim(_notes.text),
      'employees_count': int.tryParse(_employees.text.trim()),
      'annual_revenue_minor': parseMoney(_annualRevenue.text),
    };
    setState(() { _busy = true; });
    try {
      if (_isEdit) {
        await scope.api.updateCompany(widget.company!.id, patch);
      } else {
        await scope.api.createCompany(patch);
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

  static String? _trim(String value) {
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
        title: Text(_isEdit ? ArCompanies.editPageTitle : ArCompanies.newPageTitle, style: Txt.h2),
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
              title: ArCompanies.sectionProfile,
              children: [
                AppTextField(
                  fieldKey: const Key('company_name'),
                  label: ArCompanies.nameLabel,
                  controller: _name,
                  validator: (value) =>
                      (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                ),
                AppPicker<String>(
                  label: ArCompanies.industryLabel,
                  value: _industry,
                  options: const [
                    'real_estate',
                    'trading',
                    'manufacturing',
                    'technology',
                    'medical',
                    'retail',
                    'logistics',
                    'education',
                    'food',
                    'other',
                  ],
                  labelOf: industryLabel,
                  onChanged: (value) => setState(() { _industry = value; }),
                ),
                AppTextField(
                  label: ArCompanies.phoneLabel,
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  ltr: true,
                ),
                AppTextField(label: ArCompanies.websiteLabel, controller: _website, ltr: true),
              ],
            ),
            FormSection(
              title: ArCompanies.sectionLegal,
              children: [
                AppTextField(label: ArCompanies.taxNumberLabel, controller: _taxNumber, ltr: true),
                AppTextField(
                  label: ArCompanies.commercialRegisterLabel,
                  controller: _commercialRegister,
                  ltr: true,
                ),
                AppTextField(
                  label: ArCompanies.annualRevenueLabel,
                  controller: _annualRevenue,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  ltr: true,
                ),
                AppTextField(
                  label: ArCompanies.employeesCountLabel,
                  controller: _employees,
                  keyboardType: TextInputType.number,
                  ltr: true,
                ),
              ],
            ),
            FormSection(
              title: ArCompanies.sectionLocation,
              children: [
                AppPicker<String>(
                  label: ArCompanies.cityLabel,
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
                AppTextField(label: ArCompanies.addressLabel, controller: _address, maxLines: 2),
                AppTextField(label: ArCompanies.notesLabel, controller: _notes, maxLines: 4),
              ],
            ),
            const SizedBox(height: 8),
            FilledButton(
              key: const Key('company_form_save'),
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

String industryLabel(String key) {
  switch (key) {
    case 'real_estate':
      return ArCommonIndustries.real_estate;
    case 'trading':
      return ArCommonIndustries.trading;
    case 'manufacturing':
      return ArCommonIndustries.manufacturing;
    case 'technology':
      return ArCommonIndustries.technology;
    case 'medical':
      return ArCommonIndustries.medical;
    case 'retail':
      return ArCommonIndustries.retail;
    case 'logistics':
      return ArCommonIndustries.logistics;
    case 'education':
      return ArCommonIndustries.education;
    case 'food':
      return ArCommonIndustries.food;
    default:
      return ArCommonIndustries.other;
  }
}
