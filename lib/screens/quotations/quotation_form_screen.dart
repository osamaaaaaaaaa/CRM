import 'package:flutter/material.dart';

import '../../core/document_totals.dart';
import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/states.dart';
import '../documents/line_editor.dart';

/// Opens the quotation editor and returns true when something was saved.
Future<bool?> openQuotationForm(BuildContext context, {Quotation? quotation}) {
  return Navigator.of(context).push<bool>(
    MaterialPageRoute<bool>(builder: (_) => QuotationFormScreen(quotation: quotation)),
  );
}

/// Writing a quotation: who it is for, what is on it, and the rate it is taxed at.
///
/// The seller's block starts from the company's own record, because a quotation is written on
/// the company's paper and the numbers on it are the ones the tax authority knows.
class QuotationFormScreen extends StatefulWidget {
  const QuotationFormScreen({super.key, this.quotation});

  final Quotation? quotation;

  @override
  State<QuotationFormScreen> createState() => _QuotationFormScreenState();
}

class _QuotationFormScreenState extends State<QuotationFormScreen>
    with ScopeLoader<QuotationFormScreen> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _buyerName;
  late final TextEditingController _buyerTax;
  late final TextEditingController _buyerAddress;
  late final TextEditingController _sellerName;
  late final TextEditingController _sellerTax;
  late final TextEditingController _sellerAddress;
  late final TextEditingController _notes;
  late final TextEditingController _discount;
  final List<DocumentLineDraft> _lines = [];
  String _issueDate = todayInCairo();
  String? _validUntil;
  int _vatRateBp = defaultVatRateBp;
  bool _busy = false;
  String? _error;
  bool _loadingLines = false;

  bool get _isEdit => widget.quotation != null;

  @override
  void initState() {
    super.initState();
    final quotation = widget.quotation;
    _buyerName = TextEditingController(text: quotation?.buyerName ?? '');
    _buyerTax = TextEditingController();
    _buyerAddress = TextEditingController();
    _sellerName = TextEditingController(text: quotation?.sellerName ?? '');
    _sellerTax = TextEditingController();
    _sellerAddress = TextEditingController();
    _notes = TextEditingController(text: quotation?.notes ?? '');
    _discount = TextEditingController(text: moneyInput(quotation?.discountMinor));
    _issueDate = quotation?.issueDate ?? todayInCairo();
    _validUntil = quotation?.validUntil;
    _vatRateBp = quotation?.vatRateBp ?? defaultVatRateBp;
    _lines.add(DocumentLineDraft());
  }

  @override
  void onScopeReady() {
    _prefill();
  }

  Future<void> _prefill() async {
    final scope = AppScope.read(context);
    final tenant = scope.tenant;
    if (tenant != null) {
      if (_sellerName.text.isEmpty) _sellerName.text = tenant.name;
      if (_sellerTax.text.isEmpty) _sellerTax.text = tenant.taxNumber ?? '';
      if (_sellerAddress.text.isEmpty) _sellerAddress.text = tenant.address ?? '';
    }
    if (!_isEdit) return;
    setState(() { _loadingLines = true; });
    try {
      final lines = await scope.api.quotationLines(widget.quotation!.id);
      if (!mounted) return;
      setState(() {
        _lines.clear();
        for (final line in lines) {
          _lines.add(DocumentLineDraft(
            description: line.description,
            quantity: quantityMilliToInput(line.quantityMilli),
            price: moneyInput(line.unitPriceMinor),
            itemCode: line.itemCode ?? '',
          ));
        }
        if (_lines.isEmpty) _lines.add(DocumentLineDraft());
        _loadingLines = false;
      });
    } catch (_) {
      if (mounted) setState(() { _loadingLines = false; });
    }
  }

  @override
  void dispose() {
    for (final controller in [
      _buyerName,
      _buyerTax,
      _buyerAddress,
      _sellerName,
      _sellerTax,
      _sellerAddress,
      _notes,
      _discount,
    ]) {
      controller.dispose();
    }
    for (final line in _lines) {
      line.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final usable = _lines.where((line) => !line.isEmpty && line.quantityMilli > 0).toList();
    if (usable.isEmpty) {
      setState(() { _error = ArInvoices.errorLines; });
      return;
    }
    final scope = AppScope.read(context);
    final input = QuotationInput(
      buyerName: _buyerName.text.trim(),
      sellerName: _sellerName.text.trim(),
      issueDate: _issueDate,
      vatRateBp: _vatRateBp,
      discountMinor: parseMoney(_discount.text) ?? 0,
      validUntil: _validUntil,
      notes: _notes.text,
      buyerTaxNumber: _buyerTax.text,
      buyerAddress: _buyerAddress.text,
      sellerTaxNumber: _sellerTax.text,
      sellerAddress: _sellerAddress.text,
      lines: usable
          .map((line) => DocumentLineInput(
                description: line.descriptionController.text.trim(),
                quantityMilli: line.quantityMilli,
                unitPriceMinor: line.unitPriceMinor,
              ))
          .toList(),
    );
    setState(() { _busy = true; });
    try {
      if (_isEdit) {
        await scope.api.updateQuotation(widget.quotation!.id, input);
      } else {
        await scope.api.createQuotation(input);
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
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.arrow_forward_rounded, size: 20),
          tooltip: ArCommon.back,
        ),
        title: Text(
          _isEdit ? ArQuotations.editPageTitle : ArQuotations.newPageTitle,
          style: Txt.h2,
        ),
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
              title: ArQuotations.sectionCustomer,
              children: [
                AppTextField(
                  fieldKey: const Key('quotation_buyer'),
                  label: ArQuotations.buyerNameLabel,
                  controller: _buyerName,
                  validator: (value) =>
                      (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                ),
                AppTextField(label: ArQuotations.buyerTaxLabel, controller: _buyerTax, ltr: true),
                AppTextField(
                  label: ArQuotations.buyerAddressLabel,
                  controller: _buyerAddress,
                  maxLines: 2,
                ),
              ],
            ),
            FormSection(
              title: ArQuotations.sectionDetails,
              children: [
                AppDateField(
                  label: ArQuotations.issueDateLabel,
                  value: _issueDate,
                  allowClear: false,
                  onChanged: (value) => setState(() { _issueDate = value ?? _issueDate; }),
                ),
                AppDateField(
                  label: ArQuotations.validUntilLabel,
                  value: _validUntil,
                  onChanged: (value) => setState(() { _validUntil = value; }),
                ),
                AppPicker<String>(
                  label: ArInvoices.vatChoiceLabel,
                  value: _vatRateBp == 0 ? 'none' : 'standard',
                  allowClear: false,
                  options: const ['standard', 'none'],
                  labelOf: (key) => key == 'none' ? ArInvoices.vatNone : ArInvoices.vatWithRate,
                  onChanged: (value) => setState(
                    () => _vatRateBp = value == 'none' ? 0 : defaultVatRateBp,
                  ),
                ),
              ],
            ),
            FormSection(
              title: ArQuotations.sectionLines,
              children: [
                if (_loadingLines)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 12),
                    child: LoadingState(),
                  )
                else
                  DocumentLinesEditor(
                    lines: _lines,
                    vatRateBp: _vatRateBp,
                    discountController: _discount,
                    onChanged: () => setState(() {}),
                  ),
              ],
            ),
            FormSection(
              title: ArQuotations.sellerSectionTitle,
              children: [
                AppTextField(
                  fieldKey: const Key('quotation_seller'),
                  label: ArQuotations.sellerNameLabel,
                  controller: _sellerName,
                  validator: (value) =>
                      (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                ),
                AppTextField(label: ArQuotations.sellerTaxLabel, controller: _sellerTax, ltr: true),
                AppTextField(
                  label: ArQuotations.sellerAddressLabel,
                  controller: _sellerAddress,
                  maxLines: 2,
                ),
              ],
            ),
            AppTextField(label: ArQuotations.notesLabel, controller: _notes, maxLines: 3),
            const SizedBox(height: 8),
            FilledButton(
              key: const Key('quotation_form_save'),
              onPressed: _busy ? null : _save,
              child: _busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : Text(ArQuotations.saveButton),
            ),
          ],
        ),
      ),
    );
  }
}
