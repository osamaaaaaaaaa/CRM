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

/// Opens the invoice editor and returns true when something was saved.
Future<bool?> openInvoiceForm(BuildContext context, {Invoice? invoice}) {
  return Navigator.of(context).push<bool>(
    MaterialPageRoute<bool>(builder: (_) => InvoiceFormScreen(invoice: invoice)),
  );
}

/// Writing an invoice. A new one always starts as a draft: the number is issued by the
/// database, and a sent invoice is not a page that can be rewritten.
class InvoiceFormScreen extends StatefulWidget {
  const InvoiceFormScreen({super.key, this.invoice});

  final Invoice? invoice;

  @override
  State<InvoiceFormScreen> createState() => _InvoiceFormScreenState();
}

class _InvoiceFormScreenState extends State<InvoiceFormScreen>
    with ScopeLoader<InvoiceFormScreen> {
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
  String? _dueDate;
  int _vatRateBp = defaultVatRateBp;
  bool _busy = false;
  bool _loadingLines = false;
  String? _error;

  bool get _isEdit => widget.invoice != null;

  @override
  void initState() {
    super.initState();
    final invoice = widget.invoice;
    _buyerName = TextEditingController(text: invoice?.buyerName ?? '');
    _buyerTax = TextEditingController();
    _buyerAddress = TextEditingController();
    _sellerName = TextEditingController(text: invoice?.sellerName ?? '');
    _sellerTax = TextEditingController();
    _sellerAddress = TextEditingController();
    _notes = TextEditingController(text: invoice?.notes ?? '');
    _discount = TextEditingController(text: moneyInput(invoice?.discountMinor));
    _issueDate = invoice?.issueDate ?? todayInCairo();
    _dueDate = invoice?.dueDate;
    _vatRateBp = invoice?.vatRateBp ?? defaultVatRateBp;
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
      final lines = await scope.api.invoiceLines(widget.invoice!.id);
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
    if (_dueDate == null) {
      setState(() { _error = ArInvoicesErrors.dueDate; });
      return;
    }
    final usable = _lines.where((line) => !line.isEmpty && line.quantityMilli > 0).toList();
    if (usable.isEmpty) {
      setState(() { _error = ArInvoices.errorLines; });
      return;
    }
    final scope = AppScope.read(context);
    final input = InvoiceInput(
      buyerName: _buyerName.text.trim(),
      sellerName: _sellerName.text.trim(),
      issueDate: _issueDate,
      dueDate: _dueDate,
      vatRateBp: _vatRateBp,
      discountMinor: parseMoney(_discount.text) ?? 0,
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
        await scope.api.updateInvoice(widget.invoice!.id, input);
      } else {
        await scope.api.createInvoice(input);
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
        title: Text(_isEdit ? ArInvoices.editPageTitle : ArInvoices.newPageTitle, style: Txt.h2),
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
              title: ArInvoices.sectionCustomer,
              children: [
                AppTextField(
                  fieldKey: const Key('invoice_buyer'),
                  label: ArInvoices.buyerNameLabel,
                  controller: _buyerName,
                  validator: (value) =>
                      (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                ),
                AppTextField(label: ArInvoices.buyerTaxLabel, controller: _buyerTax, ltr: true),
                AppTextField(
                  label: ArInvoices.buyerAddressLabel,
                  controller: _buyerAddress,
                  maxLines: 2,
                ),
              ],
            ),
            FormSection(
              title: ArInvoices.sectionDetails,
              children: [
                AppDateField(
                  label: ArInvoices.issueDateLabel,
                  value: _issueDate,
                  allowClear: false,
                  onChanged: (value) => setState(() { _issueDate = value ?? _issueDate; }),
                ),
                AppDateField(
                  key: const Key('invoice_due_date'),
                  label: ArInvoices.dueDateLabel,
                  value: _dueDate,
                  onChanged: (value) => setState(() { _dueDate = value; }),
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
              title: ArInvoices.sectionLines,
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
              title: ArInvoices.sellerSectionTitle,
              children: [
                AppTextField(
                  fieldKey: const Key('invoice_seller'),
                  label: ArInvoices.sellerNameLabel,
                  controller: _sellerName,
                  validator: (value) =>
                      (value ?? '').trim().isEmpty ? ArValidation.required_ : null,
                ),
                AppTextField(label: ArInvoices.sellerTaxLabel, controller: _sellerTax, ltr: true),
                AppTextField(
                  label: ArInvoices.sellerAddressLabel,
                  controller: _sellerAddress,
                  maxLines: 2,
                ),
              ],
            ),
            AppTextField(label: ArInvoices.notesLabel, controller: _notes, maxLines: 3),
            const SizedBox(height: 8),
            FilledButton(
              key: const Key('invoice_form_save'),
              onPressed: _busy ? null : _save,
              child: _busy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : Text(ArInvoices.saveButton),
            ),
          ],
        ),
      ),
    );
  }
}
