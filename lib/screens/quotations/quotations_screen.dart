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
import 'quotation_detail_screen.dart';
import 'quotation_form_screen.dart';

/// The quotations list, with the tenant's own totals above it.
class QuotationsScreen extends StatefulWidget {
  const QuotationsScreen({super.key});

  @override
  State<QuotationsScreen> createState() => _QuotationsScreenState();
}

class _QuotationsScreenState extends State<QuotationsScreen> with ScopeLoader<QuotationsScreen> {
  final _search = TextEditingController();
  String _tab = 'all';
  String _term = '';
  int _reload = 0;
  QuotationTotals _totals = const QuotationTotals();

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
      final totals = await AppScope.read(context).api.quotationTotals(todayInCairo());
      if (mounted) setState(() { _totals = totals; });
    } catch (_) {
      // The tiles are context; the list still loads without them.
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
            Text(ArQuotations.title, style: Txt.h2),
            Text(ArQuotations.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('quotations_add'),
              onPressed: () async {
                final saved = await openQuotationForm(context);
                if (saved == true) {
                  _loadTotals();
                  _apply(_term, _tab);
                }
              },
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArQuotations.addButton,
            ),
        ],
      ),
      body: PagedList<Quotation>(
        reloadToken: _reload,
        emptyMessage: _term.isEmpty && _tab == 'all' ? ArQuotations.empty : ArCommon.noResults,
        header: [
          if (!scope.canWrite) const ReadOnlyNotice(),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArQuotations.kpiCount,
                  value: formatCount(_totals.total),
                  accent: Palette.brand,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArQuotations.kpiAccepted,
                  value: formatMoney(_totals.acceptedMinor),
                  accent: Palette.accent,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArQuotations.kpiPending,
                  value: formatMoney(_totals.pendingMinor),
                  accent: Palette.amber,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArQuotations.kpiExpired,
                  value: formatCount(_totals.expiredCount),
                  accent: Palette.rose,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          AppSearchField(
            controller: _search,
            hint: ArQuotations.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim(), _tab),
          ),
          const SizedBox(height: 10),
          FilterChips(
            selected: _tab,
            onSelected: (value) => _apply(_term, value),
            options: const [
              FilterOption(value: 'all', label: ArQuotations.filterAll),
              FilterOption(value: 'draft', label: ArQuotationsStatuses.draft),
              FilterOption(value: 'sent', label: ArQuotationsStatuses.sent),
              FilterOption(value: 'accepted', label: ArQuotationsStatuses.accepted),
              FilterOption(value: 'rejected', label: ArQuotationsStatuses.rejected),
              FilterOption(value: 'expired', label: ArQuotationsStatuses.expired),
            ],
          ),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.quotationsPage(
          QuotationsQuery(page: page, tab: _tab, search: _term),
        ),
        itemBuilder: (context, quotation) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => QuotationDetailScreen(quotationId: quotation.id),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        quotation.buyerName,
                        style: Txt.bodyStrong,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    quotationStatusBadge(
                      quotation.isExpired ? 'expired' : quotation.status,
                    ),
                  ],
                ),
                const SizedBox(height: 3),
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        quotation.number,
                        style: Txt.small.copyWith(fontSize: 11),
                        textDirection: TextDirection.ltr,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(' · ', style: Txt.small.copyWith(fontSize: 11)),
                    Flexible(
                      child: Text(
                        formatDate(quotation.issueDate),
                        style: Txt.small.copyWith(fontSize: 11),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      formatMoney(quotation.totalMinor),
                      style: Txt.smallStrong.copyWith(color: Palette.brand),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () async {
                final saved = await openQuotationForm(context);
                if (saved == true) {
                  _loadTotals();
                  _apply(_term, _tab);
                }
              },
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArQuotations.addButton, style: Txt.button),
            )
          : null,
    );
  }
}
