import 'package:flutter/material.dart';

import '../core/strings.dart';
import '../core/theme.dart';
import '../ui/badges.dart';
import '../ui/scope.dart';
import 'activities/activities_screen.dart';
import 'activity_log_screen.dart';
import 'collections/collections_screen.dart';
import 'companies/companies_screen.dart';
import 'contacts/contacts_screen.dart';
import 'deals/deals_screen.dart';
import 'forecast/forecast_screen.dart';
import 'invoices/invoices_screen.dart';
import 'leads/leads_screen.dart';
import 'overview/overview_screen.dart';
import 'quotations/quotations_screen.dart';
import 'realestate/brokers_screen.dart';
import 'realestate/projects_screen.dart';
import 'realestate/reservations_screen.dart';
import 'realestate/units_screen.dart';
import 'realestate/visits_screen.dart';
import 'reports/reports_screen.dart';
import 'settings/settings_screen.dart';
import 'team/team_screen.dart';

/// One place in the app: what it is called, what it looks like, and where it goes.
class Destination {
  const Destination({
    required this.label,
    required this.icon,
    required this.builder,
    this.module,
    this.tabIndex,
  });

  final String label;
  final IconData icon;
  final WidgetBuilder builder;
  final String? module;

  /// When the destination is one of the four bottom tabs, its index; otherwise it is pushed.
  final int? tabIndex;
}

/// The frame: four places a thumb reaches all day, and one sheet for everything else.
///
/// The web app draws the same split on a phone, so somebody who uses both finds the same
/// screens in the same order. A module the company does not have is not drawn at all.
class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _index = 0;

  List<Destination> _tabs(AppScope scope) => [
        Destination(
          label: ArApp.navOverview,
          icon: Icons.dashboard_outlined,
          builder: (_) => const OverviewScreen(),
          tabIndex: 0,
        ),
        Destination(
          label: ArApp.navLeads,
          icon: Icons.people_alt_outlined,
          builder: (_) => const LeadsScreen(),
          module: 'leads',
          tabIndex: 1,
        ),
        Destination(
          label: ArApp.navDealsTab,
          icon: Icons.account_tree_outlined,
          builder: (_) => const DealsScreen(),
          module: 'deals',
          tabIndex: 2,
        ),
        Destination(
          label: ArApp.navInvoices,
          icon: Icons.receipt_long_outlined,
          builder: (_) => const InvoicesScreen(),
          module: 'invoices',
          tabIndex: 3,
        ),
      ];

  List<({String label, List<Destination> items})> _groups(AppScope scope) {
    bool on(String? module) => module == null || scope.moduleEnabled(module);
    return [
      (
        label: ArApp.groupMain,
        items: [
          const Destination(
            label: ArApp.navOverview,
            icon: Icons.dashboard_outlined,
            builder: _overview,
            tabIndex: 0,
          ),
          const Destination(
            label: ArReports.title,
            icon: Icons.bar_chart_rounded,
            builder: _reports,
            module: 'reports',
          ),
          const Destination(
            label: ArForecast.title,
            icon: Icons.trending_up_rounded,
            builder: _forecast,
            module: 'forecast',
          ),
        ],
      ),
      (
        label: ArApp.groupSales,
        items: [
          const Destination(
            label: ArApp.navLeads,
            icon: Icons.people_alt_outlined,
            builder: _leads,
            module: 'leads',
            tabIndex: 1,
          ),
          const Destination(
            label: ArApp.navDeals,
            icon: Icons.account_tree_outlined,
            builder: _deals,
            module: 'deals',
            tabIndex: 2,
          ),
          const Destination(
            label: ArQuotations.title,
            icon: Icons.description_outlined,
            builder: _quotations,
            module: 'quotations',
          ),
          const Destination(
            label: ArApp.navInvoices,
            icon: Icons.receipt_long_outlined,
            builder: _invoices,
            module: 'invoices',
            tabIndex: 3,
          ),
          const Destination(
            label: ArCollections.title,
            icon: Icons.savings_outlined,
            builder: _collections,
            module: 'collections',
          ),
          const Destination(
            label: ArApp.navActivities,
            icon: Icons.checklist_rounded,
            builder: _activities,
          ),
          const Destination(
            label: ArApp.navReminders,
            icon: Icons.notifications_none_rounded,
            builder: _reminders,
          ),
        ],
      ),
      (
        label: ArApp.groupRelations,
        items: [
          const Destination(
            label: ArContacts.title,
            icon: Icons.contact_page_outlined,
            builder: _contacts,
          ),
          const Destination(
            label: ArCompanies.title,
            icon: Icons.apartment_rounded,
            builder: _companies,
          ),
        ],
      ),
      if (scope.tenant?.isRealEstate ?? false)
        (
          label: ArApp.groupRealEstate,
          items: [
            const Destination(
              label: ArProjects.title,
              icon: Icons.location_city_outlined,
              builder: _projects,
              module: 'projects',
            ),
            const Destination(
              label: ArUnits.title,
              icon: Icons.home_work_outlined,
              builder: _units,
              module: 'units',
            ),
            const Destination(
              label: ArRealEstate.navReservations,
              icon: Icons.lock_clock_outlined,
              builder: _reservations,
              module: 'reservations',
            ),
            const Destination(
              label: ArRealEstate.navBrokers,
              icon: Icons.handshake_outlined,
              builder: _brokers,
              module: 'brokers',
            ),
            const Destination(
              label: ArRealEstate.navVisits,
              icon: Icons.event_available_outlined,
              builder: _visits,
              module: 'visits',
            ),
          ],
        ),
      (
        label: ArApp.groupAdmin,
        items: [
          const Destination(
            label: ArTeam.title,
            icon: Icons.groups_outlined,
            builder: _team,
          ),
          const Destination(
            label: ArSettings.title,
            icon: Icons.settings_outlined,
            builder: _settings,
          ),
          const Destination(
            label: ArActivityLog.title,
            icon: Icons.history_rounded,
            builder: _activityLog,
          ),
        ],
      ),
    ]
        .map((group) => (
              label: group.label,
              items: group.items.where((item) => on(item.module)).toList(),
            ))
        .where((group) => group.items.isNotEmpty)
        .toList();
  }

  static Widget _overview(BuildContext context) => const OverviewScreen();
  static Widget _reports(BuildContext context) => const ReportsScreen();
  static Widget _forecast(BuildContext context) => const ForecastScreen();
  static Widget _leads(BuildContext context) => const LeadsScreen();
  static Widget _deals(BuildContext context) => const DealsScreen();
  static Widget _quotations(BuildContext context) => const QuotationsScreen();
  static Widget _invoices(BuildContext context) => const InvoicesScreen();
  static Widget _collections(BuildContext context) => const CollectionsScreen();
  static Widget _activities(BuildContext context) => const ActivitiesScreen();
  static Widget _reminders(BuildContext context) => const ActivitiesScreen(dueOnly: true);
  static Widget _contacts(BuildContext context) => const ContactsScreen();
  static Widget _companies(BuildContext context) => const CompaniesScreen();
  static Widget _projects(BuildContext context) => const ProjectsScreen();
  static Widget _units(BuildContext context) => const UnitsScreen();
  static Widget _reservations(BuildContext context) => const ReservationsScreen();
  static Widget _brokers(BuildContext context) => const BrokersScreen();
  static Widget _visits(BuildContext context) => const VisitsScreen();
  static Widget _team(BuildContext context) => const TeamScreen();
  static Widget _settings(BuildContext context) => const SettingsScreen();
  static Widget _activityLog(BuildContext context) => const ActivityLogScreen();

  void _go(AppScope scope, Destination destination) {
    final tab = destination.tabIndex;
    if (tab != null) {
      setState(() { _index = tab; });
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (context) => destination.builder(context)),
    );
  }

  Future<void> _openMore(AppScope scope) async {
    final groups = _groups(scope);
    final picked = await showModalBottomSheet<Destination>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetContext) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.72,
        minChildSize: 0.4,
        maxChildSize: 0.94,
        builder: (context, controller) => Column(
          children: [
            const SizedBox(height: 8),
            Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: Palette.border,
                borderRadius: BorderRadius.circular(Radii.pill),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 8, 6),
              child: Row(
                children: [
                  Expanded(child: Text(ArApp.more, style: Txt.h2)),
                  IconButton(
                    onPressed: () => Navigator.of(sheetContext).pop(),
                    icon: const Icon(Icons.close_rounded, size: 20),
                    color: Palette.muted,
                    tooltip: ArApp.closeMenu,
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                controller: controller,
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 20),
                children: [
                  for (final group in groups) ...[
                    Padding(
                      padding: const EdgeInsets.fromLTRB(6, 10, 6, 6),
                      child: Text(
                        group.label,
                        style: Txt.smallStrong.copyWith(color: Palette.mutedSoft),
                      ),
                    ),
                    for (final item in group.items)
                      ListTile(
                        dense: true,
                        leading: Icon(item.icon, size: 20, color: Palette.inkSoft),
                        title: Text(item.label, style: Txt.bodyStrong),
                        trailing: const Icon(Icons.chevron_left_rounded,
                            size: 18, color: Palette.mutedSoft),
                        onTap: () => Navigator.of(sheetContext).pop(item),
                      ),
                  ],
                  const Divider(height: 24),
                  ListTile(
                    dense: true,
                    leading: const Icon(Icons.logout_rounded, size: 20, color: Palette.rose),
                    title: Text(
                      ArApp.signOut,
                      style: Txt.bodyStrong.copyWith(color: Palette.rose),
                    ),
                    onTap: () async {
                      Navigator.of(sheetContext).pop();
                      await scope.onSignedOut();
                    },
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
    if (picked == null || !mounted) return;
    _go(scope, picked);
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    final tabs = _tabs(scope).where((tab) => tab.module == null || scope.moduleEnabled(tab.module!)).toList();
    final safeIndex = _index.clamp(0, tabs.length - 1);

    return Scaffold(
      body: IndexedStack(
        index: safeIndex,
        children: [for (final tab in tabs) tab.builder(context)],
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: Palette.card,
          border: Border(top: BorderSide(color: Palette.border)),
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 58,
            child: Row(
              children: [
                for (var i = 0; i < tabs.length; i++)
                  Expanded(
                    child: _TabButton(
                      label: tabs[i].label,
                      icon: tabs[i].icon,
                      active: i == safeIndex,
                      onTap: () => setState(() { _index = i; }),
                    ),
                  ),
                Expanded(
                  child: _TabButton(
                    label: ArApp.more,
                    icon: Icons.menu_rounded,
                    active: false,
                    onTap: () => _openMore(scope),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.label,
    required this.icon,
    required this.active,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = active ? Palette.brand : Palette.muted;
    return InkWell(
      onTap: onTap,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 21, color: color),
          const SizedBox(height: 2),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Txt.small.copyWith(
              fontSize: 10.5,
              color: color,
              fontWeight: active ? FontWeight.w700 : FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}

/// The bar a tab screen wears: the screen's name, the company under it, and the one action
/// the screen offers. Detail screens push their own bar with a back arrow.
class PhoneAppBar extends StatelessWidget implements PreferredSizeWidget {
  const PhoneAppBar({
    super.key,
    required this.title,
    this.subtitle,
    this.actions = const [],
    this.onBack,
    this.bottom,
  });

  final String title;
  final String? subtitle;
  final List<Widget> actions;
  final VoidCallback? onBack;
  final PreferredSizeWidget? bottom;

  @override
  Size get preferredSize => Size.fromHeight(56 + (bottom?.preferredSize.height ?? 0));

  @override
  Widget build(BuildContext context) {
    return AppBar(
      automaticallyImplyLeading: false,
      toolbarHeight: 56,
      titleSpacing: onBack == null ? 16 : 0,
      leading: onBack == null
          ? null
          : IconButton(
              onPressed: onBack,
              icon: const Icon(Icons.arrow_forward_rounded, size: 20),
              tooltip: ArCommon.back,
            ),
      title: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(title, style: Txt.h2, maxLines: 1, overflow: TextOverflow.ellipsis),
          if (subtitle != null)
            Text(
              subtitle!,
              style: Txt.small.copyWith(fontSize: 10.5),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
        ],
      ),
      actions: [...actions, const SizedBox(width: 6)],
      bottom: bottom,
    );
  }
}

/// The company's name under a screen's title, so the bar says which workspace this is.
String tenantSubtitle(BuildContext context) {
  final scope = AppScope.of(context);
  return scope.tenant?.name ?? ArApp.subtitle;
}

/// A small round button for a bar action.
class BarAction extends StatelessWidget {
  const BarAction({super.key, required this.icon, required this.onPressed, required this.tooltip});

  final IconData icon;
  final VoidCallback? onPressed;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      onPressed: onPressed,
      icon: Icon(icon, size: 20),
      color: Palette.inkSoft,
      tooltip: tooltip,
      visualDensity: VisualDensity.compact,
    );
  }
}

/// The card a tab screen puts at its top when the person may not write: it says so once, in
/// the place they would look for the missing button.
class ReadOnlyNotice extends StatelessWidget {
  const ReadOnlyNotice({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Palette.amberSoft,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          const Icon(Icons.lock_outline_rounded, size: 15, color: Palette.amber),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              ArSettings.readOnlyNotice,
              style: Txt.small.copyWith(color: const Color(0xFF92400E)),
            ),
          ),
        ],
      ),
    );
  }
}

/// A record's status in the bar of a detail screen.
class BarBadge extends StatelessWidget {
  const BarBadge({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 4),
        child: Center(child: child),
      );
}

/// The avatar used at the top of a profile block.
Widget profileAvatar(String name) => InitialAvatar(name: name, size: 42);
