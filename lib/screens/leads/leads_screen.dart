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
import 'lead_detail_screen.dart';
import 'lead_form_screen.dart';

/// The leads list: a strip of the tenant's real totals, a search, a status filter, and pages
/// that load as the thumb reaches the end. The totals come from `leads_totals`, so they
/// describe the whole book and not the page on screen.
class LeadsScreen extends StatefulWidget {
  const LeadsScreen({super.key});

  @override
  State<LeadsScreen> createState() => _LeadsScreenState();
}

class _LeadsScreenState extends State<LeadsScreen> with ScopeLoader<LeadsScreen> {
  final _search = TextEditingController();
  String _status = '';
  int _reload = 0;
  String _term = '';
  LeadsTotals _totals = const LeadsTotals();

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
      final totals = await AppScope.of(context).api.leadsTotals();
      if (mounted) setState(() { _totals = totals; });
    } catch (_) {
      // The strip is context, not the list: a refusal here leaves the numbers at zero and
      // the rows still load, which is the more useful failure.
    }
  }

  void _apply(String term, String status) {
    setState(() {
      _term = term;
      _status = status;
      _reload += 1;
    });
  }

  Future<void> _openForm({Lead? lead}) async {
    final saved = await openLeadForm(context, lead: lead);
    if (saved == true) {
      _loadTotals();
      _apply(_term, _status);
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
            Text(ArLeads.title, style: Txt.h2),
            Text(ArLeads.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
        actions: [
          if (scope.canWrite)
            IconButton(
              key: const Key('leads_add'),
              onPressed: () => _openForm(),
              icon: const Icon(Icons.add_rounded, size: 22),
              tooltip: ArLeads.addButton,
            ),
        ],
      ),
      body: PagedList<Lead>(
        reloadToken: _reload,
        emptyMessage: _term.isEmpty && _status.isEmpty ? ArLeads.empty : ArCommon.noResults,
        header: [
          if (!scope.canWrite) const ReadOnlyNotice(),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArLeads.totalLabel,
                  value: formatCount(_totals.total),
                  accent: Palette.brand,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArLeads.newCountLabel,
                  value: formatCount(_totals.newCount),
                  accent: Palette.sky,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: StatTile(
                  label: ArLeads.qualifiedCountLabel,
                  value: formatCount(_totals.qualifiedCount),
                  accent: Palette.accent,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: StatTile(
                  label: ArLeads.potentialValueLabel,
                  value: formatMoney(_totals.potentialMinor),
                  accent: Palette.amber,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          AppSearchField(
            key: const Key('leads_search'),
            controller: _search,
            hint: ArLeads.searchPlaceholder,
            onSubmitted: (value) => _apply(value.trim(), _status),
          ),
          const SizedBox(height: 10),
          FilterChips(
            selected: _status,
            onSelected: (value) => _apply(_term, value),
            options: const [
              FilterOption(value: '', label: ArCommon.all),
              FilterOption(value: 'new', label: ArLeadsStatuses.new_),
              FilterOption(value: 'contacted', label: ArLeadsStatuses.contacted),
              FilterOption(value: 'qualified', label: ArLeadsStatuses.qualified),
              FilterOption(value: 'won', label: ArLeadsStatuses.won),
              FilterOption(value: 'lost', label: ArLeadsStatuses.lost),
            ],
          ),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.leadsPage(
          LeadsQuery(
            page: page,
            search: _term,
            status: _status.isEmpty ? null : _status,
          ),
        ),
        itemBuilder: (context, lead) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => LeadDetailScreen(leadId: lead.id)),
            ),
            child: Row(
              children: [
                InitialAvatar(name: lead.name),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(lead.name, style: Txt.bodyStrong, maxLines: 1, overflow: TextOverflow.ellipsis),
                      const SizedBox(height: 1),
                      Text(
                        lead.phone ?? lead.companyName ?? '—',
                        style: Txt.small.copyWith(fontSize: 11),
                        textDirection: lead.phone != null ? TextDirection.ltr : null,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      const SizedBox(height: 4),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          leadStatusBadge(lead.status),
                          if (lead.nextFollowUpAt != null)
                            Text(
                              formatDate(lead.nextFollowUpAt),
                              style: Txt.small.copyWith(fontSize: 10),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                if (lead.amountMinor != null)
                  Text(
                    formatMoney(lead.amountMinor),
                    style: Txt.smallStrong.copyWith(color: Palette.brand),
                  ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () => _openForm(),
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArLeads.addButton, style: Txt.button),
            )
          : null,
    );
  }
}
