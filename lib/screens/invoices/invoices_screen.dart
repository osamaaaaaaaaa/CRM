import 'package:flutter/material.dart';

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
import '../shell.dart';
import 'invoice_detail_screen.dart';
import 'invoice_form_screen.dart';

/// The invoices list, with what has been collected and what is still owed above it.
class InvoicesScreen extends StatefulWidget {
  const InvoicesScreen({super.key});

  @override
  State<InvoicesScreen> createState() => _InvoicesScreenState();
}

class _InvoicesScreenState extends State<InvoicesScreen> with ScopeLoader<InvoicesScreen> {
  final _search = TextEditingController();
  String _tab = 'all';
  String _term = '';
  int _reload = 0;
  InvoiceTabCounts _counts = const InvoiceTabCounts();
  CollectionsTotals _totals = const CollectionsTotals();

  @override
  void onScopeReady() {
    _loadHeader();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _loadHeader() async {
    final api = AppScope.read(context).api;
    try {
      final results = await Future.wait([
        api.invoiceCounts(),
        api.collectionsTotals(todayInCairo()),
      ]);
      if (!mounted) return;
      setState(() {
        _counts = results[0] as InvoiceTabCounts;
        _totals = results[1] as CollectionsTotals;
      });
    } catch (_) {
      // The strip is context; the list still loads without it.
    }
  }

  void _apply(String term, String tab) {
    setState(() {
      _term = term;
      _tab = tab;
      _reload += 1;
    });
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
            Text(ArInvoices.title, style: Txt.h2),
            Text(ArInvoices.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('invoices_add'),
              onPressed: () async {
                final saved = await openInvoiceForm(context);
                if (saved == true) {
                  _loadHeader();
                  _apply(_term, _tab);
                }
              },
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArInvoices.addButton,
            ),
        ],
      ),
      body: PagedList<Invoice>(
        reloadToken: _reload,
        emptyMessage: _term.isEmpty && _tab == 'all' ? ArInvoices.empty : ArCommon.noResults,
        header: [
          if (!scope.canWrite) const ReadOnlyNotice(),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArInvoices.kpiCollected,
                  value: formatMoney(_totals.collectedMinor),
                  accent: Palette.accent,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArInvoices.kpiOutstanding,
                  value: formatMoney(_totals.outstandingMinor),
                  accent: Palette.brand,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArInvoices.kpiOverdue,
                  value: formatMoney(_totals.overdueMinor),
                  accent: Palette.rose,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArInvoices.kpiCount,
                  value: formatCount(_counts.all),
                  accent: Palette.slate,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          AppSearchField(
            controller: _search,
            hint: ArInvoices.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim(), _tab),
          ),
          const SizedBox(height: 10),
          FilterChips(
            selected: _tab,
            onSelected: (value) => _apply(_term, value),
            options: [
              FilterOption(value: 'all', label: ArInvoices.filterAll, count: _counts.all),
              FilterOption(value: 'draft', label: ArInvoicesStatuses.draft, count: _counts.draft),
              FilterOption(value: 'sent', label: ArInvoicesStatuses.sent, count: _counts.sent),
              FilterOption(
                value: 'partially_paid',
                label: ArInvoicesStatuses.partially_paid,
                count: _counts.partiallyPaid,
              ),
              FilterOption(value: 'paid', label: ArInvoicesStatuses.paid, count: _counts.paid),
              FilterOption(
                value: 'overdue',
                label: ArInvoicesStatuses.overdue,
                count: _counts.overdue,
              ),
              FilterOption(value: 'void', label: ArInvoicesStatuses.void_, count: _counts.voided),
            ],
          ),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.invoicesPage(
          InvoicesQuery(page: page, tab: _tab, search: _term),
        ),
        itemBuilder: (context, invoice) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => InvoiceDetailScreen(invoiceId: invoice.id),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        invoice.buyerName,
                        style: Txt.bodyStrong,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    invoiceStatusBadge(invoice.displayStatus),
                  ],
                ),
                const SizedBox(height: 3),
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        invoice.number,
                        style: Txt.small.copyWith(fontSize: 11),
                        textDirection: TextDirection.ltr,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(' · ', style: Txt.small.copyWith(fontSize: 11)),
                    Flexible(
                      child: Text(
                        formatDate(invoice.dueDate),
                        style: Txt.small.copyWith(fontSize: 11),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      formatMoney(invoice.totalMinor),
                      style: Txt.smallStrong.copyWith(color: Palette.brand),
                    ),
                  ],
                ),
                if (invoice.balanceMinor > 0 && invoice.status != 'draft' && invoice.status != 'void')
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      '${ArInvoices.remainingLabel}: ${formatMoney(invoice.balanceMinor)}',
                      style: Txt.small.copyWith(fontSize: 10, color: Palette.rose),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () async {
                final saved = await openInvoiceForm(context);
                if (saved == true) {
                  _loadHeader();
                  _apply(_term, _tab);
                }
              },
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArInvoices.addButton, style: Txt.button),
            )
          : null,
    );
  }
}
