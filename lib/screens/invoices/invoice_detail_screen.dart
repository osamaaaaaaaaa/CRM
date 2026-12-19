import 'package:flutter/material.dart';

import '../../core/document_totals.dart';
import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../shell.dart';
import 'invoice_form_screen.dart';

/// One invoice: what is owed, what has been paid, and the moves the chain still allows.
///
/// The database decides the status from the recorded receipts, so this screen never sets
/// "paid" by hand: it records a payment and reads the row again.
class InvoiceDetailScreen extends StatefulWidget {
  const InvoiceDetailScreen({super.key, required this.invoiceId});

  final String invoiceId;

  @override
  State<InvoiceDetailScreen> createState() => _InvoiceDetailScreenState();
}

class _InvoiceDetailScreenState extends State<InvoiceDetailScreen>
    with ScopeLoader<InvoiceDetailScreen> {
  late Future<({Invoice? invoice, List<InvoiceLine> lines, List<InvoicePayment> payments})>
      _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({Invoice? invoice, List<InvoiceLine> lines, List<InvoicePayment> payments})>
      _load() async {
    final api = AppScope.read(context).api;
    final results = await Future.wait([
      api.invoice(widget.invoiceId),
      api.invoiceLines(widget.invoiceId),
      api.invoicePayments(widget.invoiceId),
    ]);
    return (
      invoice: results[0] as Invoice?,
      lines: results[1] as List<InvoiceLine>,
      payments: results[2] as List<InvoicePayment>,
    );
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _markSent(Invoice invoice) async {
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.updateInvoiceStatus(invoice.id, 'sent'),
      success: ArInvoices.toastIssued,
    );
    if (ok) _reload();
  }

  Future<void> _backToDraft(Invoice invoice) async {
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.updateInvoiceStatus(invoice.id, 'draft'),
      success: ArInvoices.toastBackToDraft,
    );
    if (ok) _reload();
  }

  Future<void> _recordPayment(Invoice invoice) async {
    final paid = await showAppSheet<bool>(
      context,
      title: ArInvoices.recordPaymentButton,
      subtitle: '${invoice.number} · ${invoice.buyerName}',
      builder: (_) => _PaymentSheet(invoice: invoice),
    );
    if (paid == true) _reload();
  }

  Future<void> _void(Invoice invoice) async {
    final reason = await showAppSheet<String>(
      context,
      title: ArInvoices.voidTitle,
      subtitle: ArInvoices.voidMessage,
      builder: (_) => const _VoidSheet(),
    );
    if (reason == null || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.voidInvoice(invoice.id, reason),
      success: ArInvoices.toastVoided,
    );
    if (ok) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<
        ({Invoice? invoice, List<InvoiceLine> lines, List<InvoicePayment> payments})>(
      future: _future,
      builder: (context, snapshot) {
        final invoice = snapshot.data?.invoice;
        return Scaffold(
          appBar: PhoneAppBar(
            title: invoice?.number ?? ArInvoices.title,
            subtitle: invoice?.buyerName ?? ArInvoices.subtitle,
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (invoice != null && scope.canWrite && invoice.isEditable)
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openInvoiceForm(context, invoice: invoice);
                    if (saved == true) _reload();
                  },
                ),
            ],
          ),
          body: Builder(
            builder: (context) {
              if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
              if (snapshot.hasError) {
                return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
              }
              if (invoice == null) return const EmptyState(message: ArInvoices.notFound);
              final lines = snapshot.data!.lines;
              final payments = snapshot.data!.payments;
              final totals = computeDocumentTotals(
                lines
                    .map((line) => (quantityMilli: line.quantityMilli, unitPriceMinor: line.unitPriceMinor))
                    .toList(),
                invoice.discountMinor,
                invoice.vatRateBp,
              );
              final paidMinor = payments.fold<int>(0, (sum, payment) => sum + payment.amountMinor);
              final balance = totals.totalMinor - paidMinor;

              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                invoice.number,
                                style: Txt.smallStrong.copyWith(color: Palette.muted),
                                textDirection: TextDirection.ltr,
                              ),
                            ),
                            invoiceStatusBadge(invoice.displayStatus),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(invoice.buyerName, style: Txt.h2),
                        const SizedBox(height: 8),
                        Text(
                          formatMoney(totals.totalMinor),
                          style: Txt.money.copyWith(fontSize: 22, color: Palette.brand),
                        ),
                        if (invoice.status != 'draft' && invoice.status != 'void') ...[
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  '${ArInvoices.paidLabel}: ${formatMoney(paidMinor)}',
                                  style: Txt.small.copyWith(color: Palette.accent),
                                ),
                              ),
                              Text(
                                '${ArInvoices.remainingLabel}: ${formatMoney(balance)}',
                                style: Txt.smallStrong.copyWith(
                                  color: balance > 0 ? Palette.rose : Palette.accent,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(4),
                            child: LinearProgressIndicator(
                              value: totals.totalMinor == 0
                                  ? 0
                                  : (paidMinor / totals.totalMinor).clamp(0.0, 1.0),
                              minHeight: 7,
                              backgroundColor: Palette.slateSoft,
                              valueColor: const AlwaysStoppedAnimation<Color>(Palette.accent),
                            ),
                          ),
                        ],
                        if (invoice.voidedAt != null) ...[
                          const SizedBox(height: 8),
                          Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: Palette.roseSoft,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(ArInvoices.voidedBanner, style: Txt.smallStrong.copyWith(color: Palette.rose)),
                                if (invoice.voidReason != null)
                                  Text(invoice.voidReason!, style: Txt.small.copyWith(color: Palette.rose)),
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (scope.canWrite)
                    ActionRow(
                      actions: [
                        if (invoice.canSend)
                          ActionItem(
                            label: ArInvoices.markSent,
                            icon: Icons.send_outlined,
                            onTap: () => _markSent(invoice),
                          ),
                        if (invoice.canRecordPayment)
                          ActionItem(
                            label: ArInvoices.recordPaymentButton,
                            icon: Icons.payments_outlined,
                            color: Palette.accent,
                            onTap: () => _recordPayment(invoice),
                          ),
                        if (invoice.status == 'sent' && paidMinor == 0)
                          ActionItem(
                            label: ArInvoices.backToDraft,
                            icon: Icons.undo_rounded,
                            color: Palette.slate,
                            onTap: () => _backToDraft(invoice),
                          ),
                        if (invoice.canVoid)
                          ActionItem(
                            label: ArInvoices.voidButton,
                            icon: Icons.block_outlined,
                            color: Palette.rose,
                            onTap: () => _void(invoice),
                          ),
                      ],
                    ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      children: [
                        InfoRow(label: ArInvoices.issueDateLabel, value: formatDate(invoice.issueDate)),
                        InfoRow(label: ArInvoices.dueDateLabel, value: formatDate(invoice.dueDate)),
                        InfoRow(label: ArInvoices.buyerNameLabel, value: invoice.buyerName),
                        if (invoice.notes != null && invoice.notes!.trim().isNotEmpty)
                          InfoRow(label: ArInvoices.notesLabel, value: invoice.notes!),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  SectionTitle(title: ArInvoices.sectionLines),
                  AppCard(
                    child: Column(
                      children: [
                        for (final line in lines)
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 6),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(line.description, style: Txt.bodyStrong.copyWith(fontSize: 12.5)),
                                      Text(
                                        '${quantityMilliToInput(line.quantityMilli)} × ${formatMoney(line.unitPriceMinor)}',
                                        style: Txt.small.copyWith(fontSize: 10.5),
                                      ),
                                    ],
                                  ),
                                ),
                                Text(formatMoney(line.lineTotalMinor), style: Txt.smallStrong),
                              ],
                            ),
                          ),
                        const Divider(height: 18),
                        InfoRow(
                          label: ArInvoices.subtotalLabel,
                          value: formatMoney(totals.subtotalMinor),
                        ),
                        if (totals.discountMinor > 0)
                          InfoRow(
                            label: ArInvoices.discountLabel,
                            value: '- ${formatMoney(totals.discountMinor)}',
                          ),
                        InfoRow(
                          label: fillTemplate(ArInvoices.vatLabel, {'rate': '${invoice.vatRateBp / 100}'}),
                          value: formatMoney(totals.vatMinor),
                        ),
                        InfoRow(
                          label: ArInvoices.totalLabel,
                          value: formatMoney(totals.totalMinor),
                          valueColor: Palette.brand,
                        ),
                      ],
                    ),
                  ),
                  if (payments.isNotEmpty) ...[
                    const SizedBox(height: 16),
                    SectionTitle(title: ArInvoices.paymentsTitle),
                    AppCard(
                      padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
                      child: Column(
                        children: [
                          for (final payment in payments)
                            RecordRow(
                              title: formatMoney(payment.amountMinor),
                              subtitle:
                                  '${formatDate(payment.paidOn)} · ${paymentMethodLabel(payment.method)}',
                              trailing: Text(
                                payment.reference ?? '',
                                style: Txt.small.copyWith(fontSize: 10),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
        );
      },
    );
  }
}

String paymentMethodLabel(String method) {
  switch (method) {
    case 'cash':
      return ArInvoicesPaymentMethods.cash;
    case 'bank_transfer':
      return ArInvoicesPaymentMethods.bank_transfer;
    case 'cheque':
      return ArInvoicesPaymentMethods.cheque;
    case 'card':
      return ArInvoicesPaymentMethods.card;
    case 'wallet':
      return ArInvoicesPaymentMethods.wallet;
    default:
      return ArInvoicesPaymentMethods.other;
  }
}

/// Recording a receipt: how much, when, and how it arrived. The amount starts at what is
/// still owed, which is the answer almost every time.
class _PaymentSheet extends StatefulWidget {
  const _PaymentSheet({required this.invoice});

  final Invoice invoice;

  @override
  State<_PaymentSheet> createState() => _PaymentSheetState();
}

class _PaymentSheetState extends State<_PaymentSheet> {
  late final TextEditingController _amount;
  late final TextEditingController _reference;
  late final TextEditingController _note;
  String _method = 'cash';
  String _paidOn = todayInCairo();
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _amount = TextEditingController(text: moneyInput(widget.invoice.balanceMinor));
    _reference = TextEditingController();
    _note = TextEditingController();
  }

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final amount = parseMoney(_amount.text);
    if (amount == null || amount <= 0) {
      setState(() { _error = ArValidation.invalidAmount; });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.recordPayment(
        invoiceId: widget.invoice.id,
        amountMinor: amount,
        paidOn: _paidOn,
        method: _method,
        reference: _reference.text.trim().isEmpty ? null : _reference.text.trim(),
        note: _note.text.trim().isEmpty ? null : _note.text.trim(),
      ),
      success: ArInvoices.toastPayment,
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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(_error!, style: Txt.small.copyWith(color: Palette.rose)),
          ),
        AppTextField(
          fieldKey: const Key('payment_amount'),
          label: ArInvoices.totalLabel,
          controller: _amount,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          ltr: true,
        ),
        AppDateField(
          label: ArInvoices.issueDateLabel,
          value: _paidOn,
          allowClear: false,
          onChanged: (value) => setState(() { _paidOn = value ?? _paidOn; }),
        ),
        AppPicker<String>(
          keyValue: const Key('payment_method'),
          label: ArInvoices.paymentsTitle,
          value: _method,
          allowClear: false,
          options: const ['cash', 'bank_transfer', 'cheque', 'card', 'wallet', 'other'],
          labelOf: paymentMethodLabel,
          onChanged: (value) => setState(() { _method = value ?? 'cash'; }),
        ),
        AppTextField(label: ArInvoicesPaymentsColumns.reference, controller: _reference, ltr: true),
        AppTextField(label: ArInvoices.notesLabel, controller: _note, maxLines: 2),
        SheetActions(
          onSubmit: _submit,
          busy: _busy,
          submitLabel: ArInvoices.recordPaymentButton,
          onCancel: () => Navigator.of(context).pop(false),
        ),
      ],
    );
  }
}

/// Cancelling an invoice: the number stays on the record, so the reason is required.
class _VoidSheet extends StatefulWidget {
  const _VoidSheet();

  @override
  State<_VoidSheet> createState() => _VoidSheetState();
}

class _VoidSheetState extends State<_VoidSheet> {
  final _reason = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppTextField(
          fieldKey: const Key('void_reason'),
          label: ArInvoices.voidReasonLabel,
          controller: _reason,
          maxLines: 3,
          hint: ArInvoices.voidReasonPlaceholder,
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(_error!, style: Txt.small.copyWith(color: Palette.rose)),
          ),
        Text(ArInvoices.voidKeepsNumberHint, style: Txt.small.copyWith(fontSize: 10.5)),
        SheetActions(
          destructive: true,
          onSubmit: () {
            final text = _reason.text.trim();
            if (text.isEmpty) {
              setState(() { _error = ArInvoices.voidReasonRequired; });
              return;
            }
            Navigator.of(context).pop(text);
          },
          submitLabel: ArInvoices.voidConfirm,
          onCancel: () => Navigator.of(context).pop(),
        ),
      ],
    );
  }
}
