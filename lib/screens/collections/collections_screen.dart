import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/format.dart';
import '../../core/links.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/cards.dart';
import '../../ui/fields.dart';
import '../../ui/paged_list.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../invoices/invoice_detail_screen.dart';

/// Collections: who owes what, how late it is, and the message that chases it.
///
/// The totals and the customer rows come from `collections_totals` and `collections_customers`,
/// so a customer's balance is the database's own sum of their open invoices.
class CollectionsScreen extends StatefulWidget {
  const CollectionsScreen({super.key});

  @override
  State<CollectionsScreen> createState() => _CollectionsScreenState();
}

class _CollectionsScreenState extends State<CollectionsScreen> with ScopeLoader<CollectionsScreen> {
  final _search = TextEditingController();
  String _term = '';
  String _sort = 'overdue';
  int _reload = 0;
  CollectionsTotals _totals = const CollectionsTotals();

  @override
  void onScopeReady() {
    _loadTotals();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _loadTotals() async {
    try {
      final totals = await AppScope.read(context).api.collectionsTotals(todayInCairo());
      if (mounted) setState(() { _totals = totals; });
    } catch (_) {
      // The strip is context; the list still loads without it.
    }
  }

  void _apply(String term, String sort) {
    setState(() {
      _term = term;
      _sort = sort;
      _reload += 1;
    });
  }

  Future<void> _remind(CustomerDebt customer) async {
    final sent = await showAppSheet<bool>(
      context,
      title: ArCollectionsReminder.title,
      subtitle: fillTemplate(ArCollectionsReminder.subtitle, {
        'number': customer.chaseInvoiceId ?? '',
        'customer': customer.name,
      }),
      builder: (_) => _ReminderSheet(customer: customer),
    );
    if (sent == true) {
      _loadTotals();
      _apply(_term, _sort);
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
            Text(ArCollections.title, style: Txt.h2),
            Text(ArCollections.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
      ),
      body: PagedList<CustomerDebt>(
        reloadToken: _reload,
        emptyMessage: _term.isEmpty ? ArCollections.allSettled : ArCommon.noResults,
        header: [
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArCollections.kpiOutstanding,
                  value: formatMoney(_totals.outstandingMinor),
                  accent: Palette.brand,
                  hint: '${_totals.owedCount}',
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArCollections.kpiOverdue,
                  value: formatMoney(_totals.overdueMinor),
                  accent: Palette.rose,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArCollections.kpiCollected,
                  value: formatMoney(_totals.collectedMinor),
                  accent: Palette.accent,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArCollections.kpiCustomers,
                  value: formatCount(_totals.customerCount),
                  accent: Palette.slate,
                ),
              ),
            ],
          ),
          if (_totals.buckets.isNotEmpty) ...[
            const SizedBox(height: 12),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(ArCollections.bucketsTitle, style: Txt.smallStrong),
                  const SizedBox(height: 6),
                  for (final bucket in _totals.buckets)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 3),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(bucketLabel(bucket.bucket), style: Txt.small),
                          ),
                          Text(
                            formatMoney(bucket.amountMinor),
                            style: Txt.smallStrong.copyWith(
                              color: bucket.bucket == 'not_due' ? Palette.muted : Palette.rose,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          AppSearchField(
            controller: _search,
            hint: ArCollections.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim(), _sort),
          ),
          const SizedBox(height: 10),
          FilterChips(
            selected: _sort,
            onSelected: (value) => _apply(_term, value),
            options: const [
              FilterOption(value: 'overdue', label: ArCollections.kpiOverdue),
              FilterOption(value: 'outstanding', label: ArCollections.kpiOutstanding),
              FilterOption(value: 'days', label: ArCollections.daysLateValue),
              FilterOption(value: 'name', label: ArContactsNameLabel.text),
            ],
          ),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.collectionsCustomers(
          CollectionsQuery(page: page, search: _term, sort: _sort, today: todayInCairo()),
        ),
        itemBuilder: (context, customer) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 8, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        customer.name,
                        style: Txt.bodyStrong,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(
                      formatMoney(customer.outstandingMinor),
                      style: Txt.smallStrong.copyWith(color: Palette.brand),
                    ),
                  ],
                ),
                const SizedBox(height: 2),
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        fillTemplate(ArCollections.customerInvoiceCount, {
                          'count': '${customer.invoiceCount}',
                        }),
                        style: Txt.small.copyWith(fontSize: 10.5),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (customer.overdueMinor > 0) ...[
                      Text(' · ', style: Txt.small.copyWith(fontSize: 10.5)),
                      Flexible(
                        child: Text(
                          '${ArCommon.overdue}: ${formatMoney(customer.overdueMinor)}',
                          style: Txt.small.copyWith(fontSize: 10.5, color: Palette.rose),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                    if (customer.maxDaysLate > 0) ...[
                      Text(' · ', style: Txt.small.copyWith(fontSize: 10.5)),
                      Flexible(
                        child: Text(
                          fillTemplate(ArCollections.daysLateValue, {'days': '${customer.maxDaysLate}'}),
                          style: Txt.small.copyWith(fontSize: 10.5, color: Palette.rose),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  children: [
                    if (scope.canWrite)
                      TextButton.icon(
                        onPressed: () => _remind(customer),
                        icon: const Icon(Icons.chat_outlined, size: 16),
                        label: Text(ArCollections.remindButton, style: Txt.smallStrong),
                        style: TextButton.styleFrom(
                          minimumSize: const Size(44, 40),
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                        ),
                      ),
                    if (customer.chaseInvoiceId != null)
                      TextButton.icon(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => InvoiceDetailScreen(invoiceId: customer.chaseInvoiceId!),
                          ),
                        ),
                        icon: const Icon(Icons.receipt_long_outlined, size: 16),
                        label: Text(ArCollections.markPaidButton, style: Txt.smallStrong),
                        style: TextButton.styleFrom(
                          minimumSize: const Size(44, 40),
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The name column's own word, which the dictionary keeps under the contacts screen.
abstract final class ArContactsNameLabel {
  static const String text = ArContacts.nameLabel;
}

String bucketLabel(String bucket) {
  switch (bucket) {
    case 'late_1_30':
      return ArCollectionsBuckets.late_1_30;
    case 'late_31_60':
      return ArCollectionsBuckets.late_31_60;
    case 'late_60_plus':
      return ArCollectionsBuckets.late_60_plus;
    default:
      return ArCollectionsBuckets.not_due;
  }
}

/// The chase message, in one of the three registers the product offers, editable before it
/// leaves. Sending opens WhatsApp with the words in it and logs the chase on the customer.
class _ReminderSheet extends StatefulWidget {
  const _ReminderSheet({required this.customer});

  final CustomerDebt customer;

  @override
  State<_ReminderSheet> createState() => _ReminderSheetState();
}

class _ReminderSheetState extends State<_ReminderSheet> {
  final _message = TextEditingController();
  String _template = 'polite';
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _message.text = _build('polite');
  }

  @override
  void dispose() {
    _message.dispose();
    super.dispose();
  }

  String _build(String template) {
    final scope = AppScope.read(context);
    final text = switch (template) {
      'due' => ArCollectionsTemplates.due,
      'final' => ArCollectionsTemplates.final_,
      _ => ArCollectionsTemplates.polite,
    };
    return fillTemplate(text, {
      'name': widget.customer.name,
      'number': widget.customer.chaseInvoiceId ?? '',
      'amount': formatMoney(widget.customer.outstandingMinor),
      'due': widget.customer.oldestDueDate == null
          ? ArCollections.noDueDate
          : formatDate(widget.customer.oldestDueDate),
      'days': widget.customer.maxDaysLate,
      'seller': scope.tenant?.name ?? '',
    });
  }

  Future<void> _send() async {
    if (_busy) return;
    setState(() { _busy = true; });
    final scope = AppScope.read(context);
    final invoice = await scope.api.invoice(widget.customer.chaseInvoiceId ?? '');
    var logged = true;
    if (invoice != null) {
      logged = await runWrite(
        context,
        () => scope.api.logPaymentReminder(
          invoice: invoice,
          message: _message.text,
          channel: 'whatsapp',
        ),
      );
    }
    if (!mounted) return;
    await openExternal(whatsappUrl(widget.customer.customerKey));
    if (!mounted) return;
    setState(() { _busy = false; });
    if (logged) Navigator.of(context).pop(true);
  }

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: _message.text));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text(ArCollectionsReminder.copyButton)),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppPicker<String>(
          keyValue: const Key('reminder_template'),
          label: ArCollectionsReminder.templateLabel,
          value: _template,
          allowClear: false,
          options: const ['polite', 'due', 'final'],
          labelOf: (key) => switch (key) {
            'due' => ArCollectionsTemplateLabels.due,
            'final' => ArCollectionsTemplateLabels.final_,
            _ => ArCollectionsTemplateLabels.polite,
          },
          onChanged: (value) => setState(() {
            _template = value ?? 'polite';
            _message.text = _build(_template);
          }),
        ),
        AppField(
          label: ArCollectionsReminder.messageLabel,
          child: TextField(
            controller: _message,
            maxLines: 7,
            style: Txt.body,
            decoration: const InputDecoration(),
          ),
        ),
        Text(
          fillTemplate(ArCollectionsReminder.phoneLabel, {'phone': widget.customer.customerKey}),
          style: Txt.small.copyWith(fontSize: 10.5),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: _copy,
                icon: const Icon(Icons.copy_rounded, size: 16),
                label: Text(ArCollectionsReminder.copyButton),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              flex: 2,
              child: FilledButton.icon(
                key: const Key('reminder_send'),
                onPressed: _busy ? null : _send,
                icon: const Icon(Icons.chat_outlined, size: 17),
                label: Text(ArCollectionsReminder.sendWhatsApp),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
