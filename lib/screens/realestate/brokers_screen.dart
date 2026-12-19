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

/// The brokers a real-estate tenant works with, and what each one takes on a sale.
class BrokersScreen extends StatefulWidget {
  const BrokersScreen({super.key});

  @override
  State<BrokersScreen> createState() => _BrokersScreenState();
}

class _BrokersScreenState extends State<BrokersScreen> with ScopeLoader<BrokersScreen> {
  final _search = TextEditingController();
  String _term = '';
  int _reload = 0;

  @override
  void onScopeReady() {}

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _apply(String term) {
    setState(() {
      _term = term;
      _reload += 1;
    });
  }

  Future<void> _edit({Broker? broker}) async {
    final saved = await showAppSheet<bool>(
      context,
      title: broker == null
          ? ArRealEstateBrokers.dialogTitle
          : ArRealEstateBrokers.editTitle,
      builder: (_) => _BrokerSheet(broker: broker),
    );
    if (saved == true) _apply(_term);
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
            Text(ArRealEstateBrokers.title, style: Txt.h2),
            Text(ArRealEstateBrokers.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('brokers_add'),
              onPressed: () => _edit(),
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArRealEstateBrokers.newButton,
            ),
        ],
      ),
      body: PagedList<Broker>(
        reloadToken: _reload,
        emptyMessage: ArRealEstateBrokers.empty,
        header: [
          AppSearchField(
            controller: _search,
            hint: ArRealEstateBrokers.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim()),
          ),
          const SizedBox(height: 10),
        ],
        load: (page) => scope.api.brokersPage(BrokersQuery(page: page, search: _term)),
        itemBuilder: (context, broker) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
            onTap: scope.canWrite ? () => _edit(broker: broker) : null,
            child: Row(
              children: [
                InitialAvatar(name: broker.name, size: 34, color: Palette.violet),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              broker.name,
                              style: Txt.bodyStrong,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 6),
                          if (!broker.isActive)
                            Pill(label: ArRealEstateBrokers.activeNo, color: Palette.muted),
                        ],
                      ),
                      Text(
                        [
                          broker.companyName,
                          broker.phone,
                        ].whereType<String>().join(' · '),
                        style: Txt.small.copyWith(fontSize: 10.5),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                Text(
                  broker.commissionType == 'percent'
                      ? '${broker.commissionPercent ?? 0}${ArCommon.percentUnit}'
                      : formatMoney(broker.commissionAmountMinor),
                  style: Txt.smallStrong.copyWith(color: Palette.brand),
                ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () => _edit(),
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArRealEstateBrokers.newButton, style: Txt.button),
            )
          : null,
    );
  }
}

class _BrokerSheet extends StatefulWidget {
  const _BrokerSheet({this.broker});

  final Broker? broker;

  @override
  State<_BrokerSheet> createState() => _BrokerSheetState();
}

class _BrokerSheetState extends State<_BrokerSheet> with ScopeLoader<_BrokerSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _phone;
  late final TextEditingController _email;
  late final TextEditingController _company;
  late final TextEditingController _commission;
  late final TextEditingController _notes;
  String _commissionType = 'percent';
  bool _active = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final broker = widget.broker;
    _name = TextEditingController(text: broker?.name ?? '');
    _phone = TextEditingController(text: broker?.phone ?? '');
    _email = TextEditingController(text: broker?.email ?? '');
    _company = TextEditingController(text: broker?.companyName ?? '');
    _commission = TextEditingController(
      text: broker == null
          ? ''
          : (broker.commissionType == 'percent'
              ? '${broker.commissionPercent ?? ''}'
              : moneyInput(broker.commissionAmountMinor)),
    );
    _notes = TextEditingController(text: broker?.notes ?? '');
    _commissionType = broker?.commissionType ?? 'percent';
    _active = broker?.isActive ?? true;
  }

  @override
  void onScopeReady() {}

  @override
  void dispose() {
    for (final controller in [_name, _phone, _email, _company, _commission, _notes]) {
      controller.dispose();
    }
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
      'phone': _phone.text.trim().isEmpty ? null : _phone.text.trim(),
      'email': _email.text.trim().isEmpty ? null : _email.text.trim(),
      'company_name': _company.text.trim().isEmpty ? null : _company.text.trim(),
      'commission_type': _commissionType,
      'commission_percent':
          _commissionType == 'percent' ? double.tryParse(_commission.text.trim()) : null,
      'commission_amount_minor':
          _commissionType == 'percent' ? null : parseMoney(_commission.text),
      'is_active': _active,
      'notes': _notes.text.trim().isEmpty ? null : _notes.text.trim(),
    };
    try {
      if (widget.broker == null) {
        await api.createBroker(patch);
      } else {
        await api.updateBroker(widget.broker!.id, patch);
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
            fieldKey: const Key('broker_name'),
            label: ArRealEstateBrokers.nameLabel,
            controller: _name,
            validator: (value) => (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
          ),
          AppTextField(
            label: ArRealEstateBrokers.phoneLabel,
            controller: _phone,
            keyboardType: TextInputType.phone,
            ltr: true,
          ),
          AppTextField(label: ArRealEstateBrokers.emailLabel, controller: _email, ltr: true),
          AppTextField(label: ArRealEstateBrokers.companyLabel, controller: _company),
          AppPicker<String>(
            label: ArRealEstateBrokers.commissionTypeLabel,
            value: _commissionType,
            allowClear: false,
            options: const ['percent', 'amount'],
            labelOf: (key) => key == 'percent'
                ? ArRealEstateBrokers.commissionPercentLabel
                : ArRealEstateBrokers.commissionAmountLabel,
            onChanged: (value) => setState(() { _commissionType = value ?? 'percent'; }),
          ),
          AppTextField(
            label: _commissionType == 'percent'
                ? ArRealEstateBrokers.commissionPercentLabel
                : ArRealEstateBrokers.commissionAmountLabel,
            controller: _commission,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            ltr: true,
          ),
          AppSwitchRow(
            label: ArRealEstateBrokers.activeLabel,
            value: _active,
            onChanged: (value) => setState(() { _active = value; }),
          ),
          AppTextField(label: ArRealEstateBrokers.notesLabel, controller: _notes, maxLines: 2),
          SheetActions(
            onSubmit: _save,
            busy: _busy,
            submitLabel: ArRealEstateBrokers.saveButton,
            onCancel: () => Navigator.of(context).pop(false),
          ),
        ],
      ),
    );
  }
}
