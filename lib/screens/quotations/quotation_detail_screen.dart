import 'package:flutter/material.dart';

import '../../core/document_totals.dart';
import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../invoices/invoice_detail_screen.dart';
import '../shell.dart';
import 'quotation_form_screen.dart';

/// One quotation: the paper, its lines, its totals, and the moves it can still make.
class QuotationDetailScreen extends StatefulWidget {
  const QuotationDetailScreen({super.key, required this.quotationId});

  final String quotationId;

  @override
  State<QuotationDetailScreen> createState() => _QuotationDetailScreenState();
}

class _QuotationDetailScreenState extends State<QuotationDetailScreen>
    with ScopeLoader<QuotationDetailScreen> {
  late Future<({Quotation? quotation, List<QuotationLine> lines})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({Quotation? quotation, List<QuotationLine> lines})> _load() async {
    final api = AppScope.read(context).api;
    final quotation = await api.quotation(widget.quotationId);
    final lines = await api.quotationLines(widget.quotationId);
    return (quotation: quotation, lines: lines);
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _setStatus(Quotation quotation, String status) async {
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.updateQuotationStatus(quotation.id, status),
      success: ArCommon.toastStatusUpdated,
    );
    if (ok) _reload();
  }

  Future<void> _convert(Quotation quotation) async {
    final confirmed = await confirmAction(
      context,
      title: ArQuotations.convertConfirmTitle,
      message: ArQuotations.convertConfirmMessage,
      confirmLabel: ArQuotations.convertButton,
      destructive: false,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    String? invoiceId;
    final ok = await runWrite(context, () async {
      invoiceId = await api.convertQuotationToInvoice(quotation.id);
    }, success: ArCommon.toastCreated);
    if (!mounted) return;
    if (ok && invoiceId != null && invoiceId!.isNotEmpty) {
      _reload();
      await Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => InvoiceDetailScreen(invoiceId: invoiceId!)),
      );
    }
  }

  Future<void> _delete(Quotation quotation) async {
    final confirmed = await confirmAction(
      context,
      title: ArQuotations.deleteConfirmTitle,
      message: ArQuotations.deleteConfirmMessage,
      confirmLabel: ArCommon.delete,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.deleteQuotation(quotation.id),
      success: ArCommon.toastDeleted,
    );
    if (!mounted) return;
    if (ok) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<({Quotation? quotation, List<QuotationLine> lines})>(
      future: _future,
      builder: (context, snapshot) {
        final quotation = snapshot.data?.quotation;
        return Scaffold(
          appBar: PhoneAppBar(
            title: quotation?.number ?? ArQuotations.title,
            subtitle: quotation?.buyerName ?? ArQuotations.subtitle,
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (quotation != null && scope.canWrite) ...[
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openQuotationForm(context, quotation: quotation);
                    if (saved == true) _reload();
                  },
                ),
                BarAction(
                  icon: Icons.delete_outline_rounded,
                  tooltip: ArCommon.delete,
                  onPressed: () => _delete(quotation),
                ),
              ],
            ],
          ),
          body: Builder(
            builder: (context) {
              if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
              if (snapshot.hasError) {
                return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
              }
              if (quotation == null) return const EmptyState(message: ArQuotations.notFound);
              final lines = snapshot.data!.lines;
              final totals = computeDocumentTotals(
                lines
                    .map((line) => (quantityMilli: line.quantityMilli, unitPriceMinor: line.unitPriceMinor))
                    .toList(),
                quotation.discountMinor,
                quotation.vatRateBp,
              );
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
                                quotation.number,
                                style: Txt.smallStrong.copyWith(color: Palette.muted),
                                textDirection: TextDirection.ltr,
                              ),
                            ),
                            quotationStatusBadge(
                              quotation.isExpired ? 'expired' : quotation.status,
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(quotation.buyerName, style: Txt.h2),
                        const SizedBox(height: 8),
                        Text(
                          formatMoney(totals.totalMinor),
                          style: Txt.money.copyWith(fontSize: 22, color: Palette.brand),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (scope.canWrite)
                    ActionRow(
                      actions: [
                        if (quotation.status == 'draft')
                          ActionItem(
                            label: ArQuotations.markSent,
                            icon: Icons.send_outlined,
                            onTap: () => _setStatus(quotation, 'sent'),
                          ),
                        if (quotation.status == 'sent')
                          ActionItem(
                            label: ArQuotations.markAccepted,
                            icon: Icons.check_circle_outline_rounded,
                            color: Palette.accent,
                            onTap: () => _setStatus(quotation, 'accepted'),
                          ),
                        if (quotation.status == 'sent')
                          ActionItem(
                            label: ArQuotations.markRejected,
                            icon: Icons.cancel_outlined,
                            color: Palette.rose,
                            onTap: () => _setStatus(quotation, 'rejected'),
                          ),
                        if (quotation.status == 'accepted' && quotation.invoiceId == null)
                          ActionItem(
                            label: ArQuotations.convertButton,
                            icon: Icons.receipt_long_outlined,
                            color: Palette.violet,
                            onTap: () => _convert(quotation),
                          ),
                        if (quotation.invoiceId != null)
                          ActionItem(
                            label: ArQuotations.openInvoice,
                            icon: Icons.open_in_new_rounded,
                            onTap: () => Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => InvoiceDetailScreen(invoiceId: quotation.invoiceId!),
                              ),
                            ),
                          ),
                      ],
                    ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      children: [
                        InfoRow(label: ArQuotations.buyerNameLabel, value: quotation.buyerName),
                        InfoRow(
                          label: ArQuotations.issueDateLabel,
                          value: formatDate(quotation.issueDate),
                        ),
                        InfoRow(
                          label: ArQuotations.validUntilLabel,
                          value: formatDate(quotation.validUntil),
                        ),
                        InfoRow(label: ArQuotations.sellerNameLabel, value: quotation.sellerName ?? '—'),
                        if (quotation.notes != null && quotation.notes!.trim().isNotEmpty)
                          InfoRow(label: ArQuotations.notesLabel, value: quotation.notes!),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  SectionTitle(title: ArQuotations.sectionLines),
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
                                Text(
                                  formatMoney(line.lineTotalMinor),
                                  style: Txt.smallStrong,
                                ),
                              ],
                            ),
                          ),
                        const Divider(height: 18),
                        InfoRow(
                          label: ArQuotations.subtotalLabel,
                          value: formatMoney(totals.subtotalMinor),
                        ),
                        if (totals.discountMinor > 0)
                          InfoRow(
                            label: ArQuotations.discountLabel,
                            value: '- ${formatMoney(totals.discountMinor)}',
                          ),
                        InfoRow(
                          label: fillTemplate(ArQuotations.vatLabel, {'rate': '${quotation.vatRateBp / 100}'}),
                          value: formatMoney(totals.vatMinor),
                        ),
                        InfoRow(
                          label: ArQuotations.totalLabel,
                          value: formatMoney(totals.totalMinor),
                          valueColor: Palette.brand,
                        ),
                      ],
                    ),
                  ),
                ],
              );
            },
          ),
        );
      },
    );
  }
}
