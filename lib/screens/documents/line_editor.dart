import 'package:flutter/material.dart';

import '../../core/document_totals.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../ui/fields.dart';

/// One editable line on a quotation or an invoice. The controllers live in the screen so a
/// rebuild never loses what was typed.
class DocumentLineDraft {
  DocumentLineDraft({String description = '', String quantity = '1', String price = '', this.itemCode = ''})
      : descriptionController = TextEditingController(text: description),
        quantityController = TextEditingController(text: quantity),
        priceController = TextEditingController(text: price),
        itemCodeController = TextEditingController(text: itemCode);

  final TextEditingController descriptionController;
  final TextEditingController quantityController;
  final TextEditingController priceController;
  final TextEditingController itemCodeController;
  String itemCode;

  bool get isEmpty => descriptionController.text.trim().isEmpty;

  int get quantityMilli => parseQuantityMilli(quantityController.text) ?? 0;
  int get unitPriceMinor => parseMoney(priceController.text) ?? 0;

  void dispose() {
    descriptionController.dispose();
    quantityController.dispose();
    priceController.dispose();
    itemCodeController.dispose();
  }
}

/// The lines of a document and the money they add up to, in the editor and in the detail.
class DocumentLinesEditor extends StatefulWidget {
  const DocumentLinesEditor({
    super.key,
    required this.lines,
    required this.vatRateBp,
    required this.discountController,
    required this.onChanged,
    this.readOnly = false,
  });

  final List<DocumentLineDraft> lines;
  final int vatRateBp;
  final TextEditingController discountController;
  final VoidCallback onChanged;
  final bool readOnly;

  @override
  State<DocumentLinesEditor> createState() => _DocumentLinesEditorState();
}

class _DocumentLinesEditorState extends State<DocumentLinesEditor> {
  void _addLine() {
    setState(() => widget.lines.add(DocumentLineDraft()));
    widget.onChanged();
  }

  void _removeLine(int index) {
    setState(() {
      widget.lines[index].dispose();
      widget.lines.removeAt(index);
      if (widget.lines.isEmpty) widget.lines.add(DocumentLineDraft());
    });
    widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final totals = computeDocumentTotals(
      widget.lines
          .where((line) => !line.isEmpty)
          .map((line) => (quantityMilli: line.quantityMilli, unitPriceMinor: line.unitPriceMinor))
          .toList(),
      parseMoney(widget.discountController.text) ?? 0,
      widget.vatRateBp,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var index = 0; index < widget.lines.length; index++)
          _lineCard(index, widget.lines[index]),
        if (!widget.readOnly)
          Padding(
            padding: const EdgeInsets.only(top: 4, bottom: 12),
            child: OutlinedButton.icon(
              key: const Key('document_add_line'),
              onPressed: _addLine,
              icon: const Icon(Icons.add_rounded, size: 18),
              label: Text(ArInvoices.addLineButton),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(44)),
            ),
          ),
        AppField(
          label: ArInvoices.discountLabel,
          child: TextFormField(
            key: const Key('document_discount'),
            controller: widget.discountController,
            readOnly: widget.readOnly,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            textDirection: TextDirection.ltr,
            onChanged: (_) => setState(widget.onChanged),
            style: Txt.bodyStrong,
            validator: (value) {
              final text = (value ?? '').trim();
              if (text.isEmpty) return null;
              final minor = parseMoney(text);
              if (minor == null) return ArInvoices.errorDiscount;
              if (minor > totals.subtotalMinor) return ArInvoices.errorDiscount;
              return null;
            },
            decoration: const InputDecoration(hintText: '0'),
          ),
        ),
        _totalsCard(totals),
      ],
    );
  }

  Widget _lineCard(int index, DocumentLineDraft line) {
    final total = lineTotalMinor(line.unitPriceMinor, line.quantityMilli);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.fromLTRB(10, 8, 6, 4),
      decoration: BoxDecoration(
        color: Palette.page,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Palette.border),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Text(
                fillTemplate(ArInvoices.lineNumber, {'number': '${index + 1}'}),
                style: Txt.smallStrong.copyWith(color: Palette.brand),
              ),
              const Spacer(),
              Text(formatMoney(total), style: Txt.smallStrong),
              if (!widget.readOnly)
                IconButton(
                  onPressed: () => _removeLine(index),
                  icon: const Icon(Icons.close_rounded, size: 16),
                  color: Palette.muted,
                  tooltip: ArInvoices.removeLineAria,
                  visualDensity: VisualDensity.compact,
                  constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                ),
            ],
          ),
          TextFormField(
            controller: line.descriptionController,
            readOnly: widget.readOnly,
            style: Txt.bodyStrong,
            onChanged: (_) => setState(widget.onChanged),
            decoration: InputDecoration(
              hintText: ArInvoices.lineDescriptionPlaceholder,
              isDense: true,
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            ),
            validator: (value) {
              if (line.isEmpty && widget.lines.length == 1) return ArInvoices.errorLines;
              return null;
            },
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              Expanded(
                child: TextFormField(
                  controller: line.quantityController,
                  readOnly: widget.readOnly,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  textDirection: TextDirection.ltr,
                  style: Txt.body,
                  onChanged: (_) => setState(widget.onChanged),
                  decoration: InputDecoration(
                    labelText: ArInvoices.lineQuantityLabel,
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  ),
                  validator: (value) {
                    if (line.isEmpty) return null;
                    return parseQuantityMilli(value ?? '') == null ? ArInvoices.errorQuantity : null;
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                flex: 2,
                child: TextFormField(
                  controller: line.priceController,
                  readOnly: widget.readOnly,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  textDirection: TextDirection.ltr,
                  style: Txt.body,
                  onChanged: (_) => setState(widget.onChanged),
                  decoration: InputDecoration(
                    labelText: ArInvoices.lineUnitPriceLabel,
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  ),
                  validator: (value) {
                    if (line.isEmpty) return null;
                    return parseMoney(value ?? '') == null ? ArInvoices.errorPrice : null;
                  },
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _totalsCard(DocumentTotals totals) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Palette.brandLight,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        children: [
          _totalRow(ArInvoices.subtotalLabel, formatMoney(totals.subtotalMinor)),
          if (totals.discountMinor > 0)
            _totalRow(ArInvoices.discountLabel, '- ${formatMoney(totals.discountMinor)}'),
          _totalRow(
            fillTemplate(ArInvoices.vatLabelRated, {'rate': '${widget.vatRateBp / 100}'}),
            formatMoney(totals.vatMinor),
          ),
          const Divider(height: 14),
          Row(
            children: [
              Expanded(child: Text(ArInvoices.totalLabel, style: Txt.bodyStrong)),
              Text(
                formatMoney(totals.totalMinor),
                style: Txt.money.copyWith(color: Palette.brand, fontSize: 16),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _totalRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Expanded(child: Text(label, style: Txt.small)),
          Text(value, style: Txt.smallStrong.copyWith(color: Palette.ink)),
        ],
      ),
    );
  }
}
