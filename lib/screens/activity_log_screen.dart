import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/strings.dart';
import '../core/theme.dart';
import '../data/api.dart';
import '../data/models.dart';
import '../ui/cards.dart';
import '../ui/fields.dart';
import '../ui/paged_list.dart';
import '../ui/scope.dart';

/// The audit trail: who changed what, when. Read-only, and the only screen that names the
/// tables it reads, because that is what an audit is.
class ActivityLogScreen extends StatefulWidget {
  const ActivityLogScreen({super.key});

  @override
  State<ActivityLogScreen> createState() => _ActivityLogScreenState();
}

class _ActivityLogScreenState extends State<ActivityLogScreen> {
  String _table = '';
  int _reload = 0;

  void _apply(String table) {
    setState(() {
      _table = table;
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
            Text(ArActivityLog.title, style: Txt.h2),
            Text(ArActivityLog.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
      ),
      body: PagedList<ActivityLogEntry>(
        reloadToken: _reload,
        emptyMessage: _table.isEmpty ? ArActivityLog.empty : ArActivityLog.emptyFiltered,
        header: [
          FilterChips(
            selected: _table,
            onSelected: _apply,
            options: const [
              FilterOption(value: '', label: ArActivityLog.tableAll),
              FilterOption(value: 'leads', label: ArActivityLogTables.leads),
              FilterOption(value: 'deals', label: ArActivityLogTables.deals),
              FilterOption(value: 'invoices', label: ArActivityLogTables.invoices),
              FilterOption(value: 'quotations', label: ArActivityLogTables.quotations),
              FilterOption(value: 'units', label: ArActivityLogTables.units),
              FilterOption(value: 'contacts', label: ArActivityLogTables.contacts),
              FilterOption(value: 'companies', label: ArActivityLogTables.companies),
            ],
          ),
          const SizedBox(height: 8),
          Text(ArActivityLog.adminOnlyHint, style: Txt.small.copyWith(fontSize: 10)),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.activityLogPage(
          ActivityLogQuery(
            page: page,
            tableName: _table.isEmpty ? null : _table,
          ),
        ),
        itemBuilder: (context, entry) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    _actionPill(entry.action),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        tableLabel(entry.tableName),
                        style: Txt.bodyStrong.copyWith(fontSize: 12.5),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        formatDateTime(entry.occurredAt),
                        style: Txt.small.copyWith(fontSize: 10),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 3),
                Text(
                  entry.actorEmail ?? ArActivityLog.systemActor,
                  style: Txt.small.copyWith(fontSize: 10.5),
                  textDirection: TextDirection.ltr,
                ),
                if (entry.changedFields.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 3),
                    child: Text(
                      entry.changedFields.map(fieldLabel).join(ArCommon.listSeparator),
                      style: Txt.small.copyWith(fontSize: 10, color: Palette.mutedSoft),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _actionPill(String action) {
    final color = switch (action) {
      'insert' => Palette.accent,
      'delete' => Palette.rose,
      _ => Palette.brand,
    };
    final label = switch (action) {
      'insert' => ArActivityLogActions.insert,
      'delete' => ArActivityLogActions.delete,
      _ => ArActivityLogActions.update,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(label, style: Txt.smallStrong.copyWith(fontSize: 9.5, color: color)),
    );
  }
}

String tableLabel(String table) {
  switch (table) {
    case 'leads':
      return ArActivityLogTables.leads;
    case 'deals':
      return ArActivityLogTables.deals;
    case 'contacts':
      return ArActivityLogTables.contacts;
    case 'companies':
      return ArActivityLogTables.companies;
    case 'quotations':
      return ArActivityLogTables.quotations;
    case 'invoices':
      return ArActivityLogTables.invoices;
    case 'units':
      return ArActivityLogTables.units;
    case 'projects':
      return ArActivityLogTables.projects;
    case 'payment_plans':
      return ArActivityLogTables.payment_plans;
    case 'installments':
      return ArActivityLogTables.installments;
    default:
      return ArActivityLog.unknownTable;
  }
}

/// A column name in the product's own words where the dictionary has one.
String fieldLabel(String field) {
  const labels = {
    'name': ArLeads.nameLabel,
    'status': ArLeads.statusLabel,
    'phone': ArLeads.phoneLabel,
    'email': ArLeads.emailLabel,
    'amount_minor': ArDeals.amountLabel,
    'stage_id': ArDeals.stageLabel,
    'priority': ArLeads.priorityLabel,
    'owner_id': ArLeads.ownerLabel,
    'due_at': ArActivities.dueAtLabel,
    'subject': ArActivities.subjectLabel,
    'total_minor': ArInvoices.totalLabel,
    'due_date': ArInvoices.dueDateLabel,
    'price_minor': ArUnits.priceLabel,
    'unit_type': ArUnits.typeLabel,
    'notes': ArCommon.notes,
  };
  return labels[field] ?? ArActivityLog.unknownField;
}
