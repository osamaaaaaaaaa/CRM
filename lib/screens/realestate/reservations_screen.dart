import 'package:flutter/material.dart';

import '../../core/format.dart';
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
import 'units_screen.dart';

/// Reservations: the units held for a customer, and how long is left on each hold.
///
/// A hold is a database row with an expiry, not a status on the unit, so a lapsed hold frees the
/// unit by itself and the history stays readable.
class ReservationsScreen extends StatefulWidget {
  const ReservationsScreen({super.key});

  @override
  State<ReservationsScreen> createState() => _ReservationsScreenState();
}

class _ReservationsScreenState extends State<ReservationsScreen>
    with ScopeLoader<ReservationsScreen> {
  String _scope = 'active';
  int _reload = 0;
  Map<String, int> _counts = const {};

  @override
  void onScopeReady() {
    _loadCounts();
  }

  Future<void> _loadCounts() async {
    try {
      final counts = await AppScope.read(context).api.holdCounts();
      if (mounted) setState(() { _counts = counts; });
    } catch (_) {
      // The tab numbers are context; the list still loads without them.
    }
  }

  void _apply(String scope) {
    setState(() {
      _scope = scope;
      _reload += 1;
    });
  }

  Future<void> _release(UnitHold hold) async {
    final confirmed = await confirmAction(
      context,
      title: ArRealEstateReservations.releaseConfirm,
      message: hold.unitCode ?? '',
      confirmLabel: ArRealEstateReservations.releaseButton,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.releaseHold(hold.id),
      success: ArRealEstateReservations.releasedToast,
    );
    if (!ok) return;
    _loadCounts();
    _apply(_scope);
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
            Text(ArRealEstateReservations.title, style: Txt.h2),
            Text(ArRealEstateReservations.subtitle, style: Txt.small.copyWith(fontSize: 10.5)),
          ],
        ),
      ),
      body: PagedList<UnitHold>(
        reloadToken: _reload,
        emptyMessage: _scope == 'active'
            ? ArRealEstateReservations.emptyActive
            : ArRealEstateReservations.emptyHistory,
        header: [
          FilterChips(
            selected: _scope,
            onSelected: _apply,
            options: [
              FilterOption(
                value: 'active',
                label: ArRealEstateReservations.activeTab,
                count: _counts['active'],
              ),
              FilterOption(
                value: 'finished',
                label: ArRealEstateReservations.historyTab,
                count: _counts['finished'],
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(ArRealEstateReservations.honestNote, style: Txt.small.copyWith(fontSize: 10)),
          const SizedBox(height: 6),
        ],
        load: (page) => scope.api.holdsPage(HoldsQuery(page: page, scope: _scope)),
        itemBuilder: (context, hold) => Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: AppCard(
            padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            hold.unitCode ?? ArRealEstateReservations.unitLabel,
                            style: Txt.bodyStrong,
                          ),
                          const SizedBox(width: 6),
                          Text(
                            hold.status == 'active'
                                ? ArRealEstateReservations.holdActive
                                : ArRealEstateReservations.holdReleased,
                            style: Txt.small.copyWith(fontSize: 10, color: Palette.muted),
                          ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        hold.customerName ?? hold.customerPhone ?? '—',
                        style: Txt.small.copyWith(fontSize: 11),
                      ),
                      Text(
                        '${ArRealEstateReservations.colExpires}: ${formatDateTime(hold.expiresAt)}',
                        style: Txt.small.copyWith(fontSize: 10, color: Palette.mutedSoft),
                      ),
                    ],
                  ),
                ),
                if (scope.canWrite && hold.isActive)
                  TextButton(
                    onPressed: () => _release(hold),
                    child: Text(
                      ArRealEstateReservations.releaseButton,
                      style: Txt.smallStrong.copyWith(color: Palette.rose),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
      floatingActionButton: scope.canWrite
          ? FloatingActionButton.extended(
              onPressed: () => _pickUnitAndHold(context),
              backgroundColor: Palette.brand,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add_rounded, size: 20),
              label: Text(ArRealEstateReservations.newButton, style: Txt.button),
            )
          : null,
    );
  }
}

/// A hold starts from a unit, so the sheet first asks which one.
Future<void> _pickUnitAndHold(BuildContext context) async {
  final api = AppScope.read(context).api;
  final units = await api.unitsPage(const UnitsQuery(pageSize: 100, status: 'available'));
  if (!context.mounted) return;
  if (units.rows.isEmpty) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text(ArRealEstateReservations.emptyUnits)),
    );
    return;
  }
  final unit = await showAppSheet<Unit>(
    context,
    title: ArRealEstateReservations.unitLabel,
    builder: (sheetContext) => Column(
      children: [
        for (final unit in units.rows)
          ListTile(
            title: Text(unit.code, style: Txt.bodyStrong),
            subtitle: Text(formatMoney(unit.priceMinor), style: Txt.small),
            onTap: () => Navigator.of(sheetContext).pop(unit),
          ),
      ],
    ),
  );
  if (unit == null || !context.mounted) return;
  await Navigator.of(context).push(
    MaterialPageRoute<void>(builder: (_) => UnitDetailScreen(unitId: unit.id)),
  );
}
