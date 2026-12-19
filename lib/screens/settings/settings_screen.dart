import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';

/// The company's own settings: who you are, what the company is, and what this app may show.
///
/// Everything a phone does not need to change is shown and not edited; the company's record is
/// editable by the two roles the database lets write it, and nobody else sees a save button
/// that would be refused.
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> with ScopeLoader<SettingsScreen> {
  late Future<({List<TeamMember> members, Tenant? tenant})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({List<TeamMember> members, Tenant? tenant})> _load() async {
    final api = AppScope.read(context).api;
    final results = await Future.wait([api.teamMembers(), api.activeTenant()]);
    return (members: results[0] as List<TeamMember>, tenant: results[1] as Tenant?);
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _editCompany(Tenant tenant) async {
    final saved = await showAppSheet<bool>(
      context,
      title: ArSettings.title,
      subtitle: tenant.name,
      builder: (_) => _CompanySheet(tenant: tenant),
    );
    if (saved == true && mounted) {
      await AppScope.read(context).onRefreshTenant();
      if (mounted) _reload();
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
            Text(ArSettings.title, style: Txt.h2),
            Text(ArSettings.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
      ),
      body: FutureBuilder<({List<TeamMember> members, Tenant? tenant})>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
          if (snapshot.hasError) {
            return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
          }
          final data = snapshot.data!;
          final me = data.members.where((member) => member.userId == scope.session.userId).toList();
          final myName = me.isEmpty ? scope.session.email : me.first.name;
          final tenant = data.tenant;
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              AppCard(
                child: Row(
                  children: [
                    InitialAvatar(name: myName, size: 46),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(myName, style: Txt.h2, maxLines: 1),
                          Text(
                            scope.session.email,
                            style: Txt.small.copyWith(fontSize: 10.5),
                            textDirection: TextDirection.ltr,
                          ),
                        ],
                      ),
                    ),
                    if (scope.session.tenantRole != null)
                      Pill(label: roleLabel(scope.session.tenantRole!), color: Palette.brand),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              SectionTitle(
                title: ArSettings.sectionIdentity,
                actionLabel: scope.canManage ? ArCommon.edit : null,
                onAction: scope.canManage && tenant != null ? () => _editCompany(tenant) : null,
              ),
              AppCard(
                child: Column(
                  children: [
                    InfoRow(label: ArSettings.companyNameLabel, value: tenant?.name ?? '—'),
                    InfoRow(
                      label: ArModules.businessTypeLabel,
                      value: tenant == null ? '—' : businessTypeLabel(tenant.businessType),
                    ),
                    InfoRow(label: ArSettings.phoneLabel, value: tenant?.phone ?? '—', ltr: true),
                    InfoRow(label: ArSettings.cityLabel, value: tenant?.city ?? '—'),
                    InfoRow(label: ArSettings.addressLabel, value: tenant?.address ?? '—'),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              SectionTitle(title: ArSettings.sectionTax),
              AppCard(
                child: Column(
                  children: [
                    InfoRow(label: ArSettings.taxNumberLabel, value: tenant?.taxNumber ?? '—', ltr: true),
                    InfoRow(
                      label: ArSettings.commercialRegisterLabel,
                      value: tenant?.commercialRegister ?? '—',
                      ltr: true,
                    ),
                    InfoRow(
                      label: ArSettings.vatRateLabel,
                      value: tenant == null ? '—' : '${tenant.vatRateBp / 100}%',
                    ),
                  ],
                ),
              ),
              if (!scope.canManage) ...[
                const SizedBox(height: 10),
                Text(ArSettings.readOnlyNotice, style: Txt.small),
              ],
              const SizedBox(height: 14),
              SectionTitle(title: ArModules.title, subtitle: ArModules.subtitle),
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final module in moduleNames(tenant))
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          children: [
                            const Icon(Icons.check_circle_rounded, size: 15, color: Palette.accent),
                            const SizedBox(width: 8),
                            Expanded(child: Text(module, style: Txt.body)),
                          ],
                        ),
                      ),
                    if (moduleNames(tenant).isEmpty)
                      Text(ArModules.disabledBody, style: Txt.small),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              OutlinedButton.icon(
                key: const Key('settings_sign_out'),
                onPressed: () async {
                  final confirmed = await confirmAction(
                    context,
                    title: ArApp.signOut,
                    message: scope.session.email,
                    confirmLabel: ArApp.signOut,
                  );
                  if (!confirmed || !context.mounted) return;
                  await scope.onSignedOut();
                },
                icon: const Icon(Icons.logout_rounded, size: 18, color: Palette.rose),
                label: Text(
                  ArApp.signOut,
                  style: Txt.button.copyWith(color: Palette.rose),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

String businessTypeLabel(String key) {
  switch (key) {
    case 'real_estate':
      return ArBusinessTypes.real_estate;
    case 'software':
      return ArBusinessTypes.software;
    case 'trading':
      return ArBusinessTypes.trading;
    case 'services':
      return ArBusinessTypes.services;
    case 'contracting':
      return ArBusinessTypes.contracting;
    case 'education':
      return ArBusinessTypes.education;
    default:
      return ArBusinessTypes.other;
  }
}

/// The modules a company has, in the product's own words.
List<String> moduleNames(Tenant? tenant) {
  final modules = tenant?.enabledModules ?? const <String>[];
  const labels = {
    'leads': ArApp.navLeads,
    'deals': ArApp.navDealsTab,
    'quotations': ArApp.navQuotations,
    'invoices': ArApp.navInvoices,
    'collections': ArApp.navCollections,
    'reports': ArApp.navReports,
    'forecast': ArApp.navForecast,
    'projects': ArApp.navProjects,
    'units': ArApp.navUnits,
    'reservations': ArRealEstate.navReservations,
    'brokers': ArRealEstate.navBrokers,
    'visits': ArRealEstate.navVisits,
    'automation': ArApp.navAutomation,
    'custom_fields': ArApp.navCustomFields,
    'inventory': ArApp.navInventory,
    'purchase_orders': ArApp.navPurchaseOrders,
    'calls': ArApp.navCalls,
    'email': ArMailPersonal.title,
  };
  return [
    for (final module in modules)
      if (labels[module] != null) labels[module]!,
  ];
}

/// The company's own record, editable by an owner or an admin.
class _CompanySheet extends StatefulWidget {
  const _CompanySheet({required this.tenant});

  final Tenant tenant;

  @override
  State<_CompanySheet> createState() => _CompanySheetState();
}

class _CompanySheetState extends State<_CompanySheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _phone;
  late final TextEditingController _address;
  late final TextEditingController _taxNumber;
  late final TextEditingController _commercialRegister;
  late final TextEditingController _vatRate;
  String? _city;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(text: widget.tenant.name);
    _phone = TextEditingController(text: widget.tenant.phone ?? '');
    _address = TextEditingController(text: widget.tenant.address ?? '');
    _taxNumber = TextEditingController(text: widget.tenant.taxNumber ?? '');
    _commercialRegister = TextEditingController(text: widget.tenant.commercialRegister ?? '');
    _vatRate = TextEditingController(text: '${widget.tenant.vatRateBp / 100}');
    _city = widget.tenant.city;
  }

  @override
  void dispose() {
    for (final controller in [_name, _phone, _address, _taxNumber, _commercialRegister, _vatRate]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final rate = double.tryParse(_vatRate.text.trim());
    if (rate == null || rate < 0 || rate > 100) {
      setState(() { _error = ArSettings.vatRateError; });
      return;
    }
    setState(() { _busy = true; });
    final api = AppScope.read(context).api;
    try {
      await api.updateTenant(widget.tenant.id, {
        'name': _name.text.trim(),
        'phone': _trim(_phone.text),
        'address': _trim(_address.text),
        'city': _city,
        'tax_number': _trim(_taxNumber.text),
        'commercial_register': _trim(_commercialRegister.text),
        'vat_rate_bp': (rate * 100).round(),
      });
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
            fieldKey: const Key('tenant_name'),
            label: ArSettings.companyNameLabel,
            controller: _name,
            validator: (value) => (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
          ),
          AppTextField(
            label: ArSettings.phoneLabel,
            controller: _phone,
            keyboardType: TextInputType.phone,
            ltr: true,
          ),
          AppPicker<String>(
            label: ArSettings.cityLabel,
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
            labelOf: (key) => key,
            onChanged: (value) => setState(() { _city = value; }),
          ),
          AppTextField(label: ArSettings.addressLabel, controller: _address, maxLines: 2),
          AppTextField(label: ArSettings.taxNumberLabel, controller: _taxNumber, ltr: true),
          AppTextField(
            label: ArSettings.commercialRegisterLabel,
            controller: _commercialRegister,
            ltr: true,
          ),
          AppTextField(
            fieldKey: const Key('tenant_vat'),
            label: ArSettings.vatRateLabel,
            controller: _vatRate,
            ltr: true,
            hint: ArSettings.vatRateSuffix,
          ),
          SheetActions(
            onSubmit: _save,
            busy: _busy,
            submitLabel: ArSettings.saveCompanyButton,
            onCancel: () => Navigator.of(context).pop(false),
          ),
        ],
      ),
    );
  }
}
