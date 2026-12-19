import 'package:rawafed_crm/data/models.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/shell.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi apiFor(Tenant tenant) => FakeCrmApi(
        tenant: tenant,
        session: testSession('owner'),
        leads: const [testLead],
        dealRows: const [testDeal],
        stageRows: const [openStage, wonStage],
        activities: const [openTask],
        invoices: const [testInvoice],
        members: const [testMember],
      );

  testWidgets('the shell gives a thumb four places and a sheet for the rest', (tester) async {
    await pumpScreen(tester, const AppShell(), api: apiFor(testTenant));

    expect(find.text(ArApp.navOverview), findsWidgets);
    expect(find.text(ArApp.navLeads), findsWidgets);
    expect(find.text(ArApp.navDealsTab), findsWidgets);
    expect(find.text(ArApp.navInvoices), findsWidgets);
    expect(find.text(ArApp.more), findsOneWidget);
  });

  testWidgets('the more sheet lists the screens the company has', (tester) async {
    await pumpScreen(tester, const AppShell(), api: apiFor(testTenant));

    await tester.tap(find.text(ArApp.more));
    await settle(tester);

    expect(find.text(ArTeam.title), findsOneWidget);
    expect(find.text(ArSettings.title), findsOneWidget);
    expect(find.text(ArActivityLog.title), findsOneWidget);
    // A real-estate tenant gets the property screens.
    expect(find.text(ArProjects.title), findsOneWidget);
    expect(find.text(ArRealEstate.navReservations), findsOneWidget);
  });

  testWidgets('a trading tenant never sees the property screens', (tester) async {
    await pumpScreen(tester, const AppShell(), api: apiFor(tradingTenant), tenant: tradingTenant);

    await tester.tap(find.text(ArApp.more));
    await settle(tester);

    expect(find.text(ArProjects.title), findsNothing);
    expect(find.text(ArUnits.title), findsNothing);
    expect(find.text(ArRealEstate.navReservations), findsNothing);
    expect(find.text(ArRealEstate.navBrokers), findsNothing);
    expect(find.text(ArRealEstate.navVisits), findsNothing);
    // And the group heading is not left hanging over nothing.
    expect(find.text(ArApp.groupRealEstate), findsNothing);
  });

  testWidgets('a module the company turned off is not drawn', (tester) async {
    const noInvoices = Tenant(
      id: 'tenant-3',
      name: 'شركة بلا فواتير',
      businessType: 'trading',
      enabledModules: ['leads', 'deals'],
    );
    await pumpScreen(tester, const AppShell(), api: apiFor(noInvoices), tenant: noInvoices);

    expect(find.text(ArApp.navInvoices), findsNothing);

    await tester.tap(find.text(ArApp.more));
    await settle(tester);
    expect(find.text(ArApp.navInvoices), findsNothing);
    expect(find.text(ArCollections.title), findsNothing);
  });
}
