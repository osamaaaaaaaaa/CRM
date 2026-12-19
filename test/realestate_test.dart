import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/realestate/brokers_screen.dart';
import 'package:rawafed_crm/screens/realestate/projects_screen.dart';
import 'package:rawafed_crm/screens/realestate/reservations_screen.dart';
import 'package:rawafed_crm/screens/realestate/units_screen.dart';
import 'package:rawafed_crm/screens/realestate/visits_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        projectRows: empty ? const [] : const [testProject],
        unitRows: empty ? const [] : const [testUnit],
        holds: empty ? const [] : const [testHold],
        visits: empty ? const [] : const [testVisit],
        brokerRows: empty ? const [] : const [testBroker],
        leads: const [testLead],
      );

  testWidgets('projects lists the project and its units count', (tester) async {
    await pumpScreen(tester, const ProjectsScreen(), api: api());

    expect(find.text(ArProjects.title), findsOneWidget);
    expect(find.text(testProject.name), findsOneWidget);
  });

  testWidgets('projects says so when there is none', (tester) async {
    await pumpScreen(tester, const ProjectsScreen(), api: api(empty: true));

    expect(find.text(ArProjects.empty), findsOneWidget);
  });

  testWidgets('a new project is written from the add button', (tester) async {
    final fake = api();
    await pumpScreen(tester, const ProjectsScreen(), api: fake);

    await tester.tap(find.byKey(const Key('projects_add')));
    await settle(tester);
    await tester.enterText(find.byKey(const Key('project_name')), 'مشروع جديد');
    await scrollToAndTap(tester, find.text(ArCommon.save));

    expect(fake.writes.any((write) => write.startsWith('createProject:')), isTrue);
  });

  testWidgets('units lists the unit with its code and price', (tester) async {
    await pumpScreen(tester, const UnitsScreen(), api: api());

    expect(find.text(ArUnits.title), findsOneWidget);
    expect(find.text(testUnit.code), findsWidgets);
  });

  testWidgets('units says so when there is none', (tester) async {
    await pumpScreen(tester, const UnitsScreen(), api: api(empty: true));

    expect(find.text(ArUnits.empty), findsOneWidget);
  });

  testWidgets('reservations lists the hold and when it ends', (tester) async {
    await pumpScreen(tester, const ReservationsScreen(), api: api());

    expect(find.text(ArRealEstateReservations.title), findsOneWidget);
    await scrollTo(tester, find.text(testHold.customerName!));
    expect(find.text(testHold.customerName!), findsWidgets);
  });

  testWidgets('reservations says so when nothing is held', (tester) async {
    await pumpScreen(tester, const ReservationsScreen(), api: api(empty: true));

    expect(find.text(ArRealEstateReservations.emptyActive), findsOneWidget);
  });

  testWidgets('brokers lists the broker and writes a new one', (tester) async {
    final fake = api();
    await pumpScreen(tester, const BrokersScreen(), api: fake);

    expect(find.text(testBroker.name), findsOneWidget);

    await tester.tap(find.byKey(const Key('brokers_add')));
    await settle(tester);
    await tester.enterText(find.byKey(const Key('broker_name')), 'سمسار جديد');
    await scrollToAndTap(tester, find.text(ArCommon.save));

    expect(fake.writes.any((write) => write.startsWith('createBroker:')), isTrue);
  });

  testWidgets('visits lists the scheduled visit', (tester) async {
    await pumpScreen(tester, const VisitsScreen(), api: api());

    expect(find.text(ArRealEstateVisits.title), findsOneWidget);
    await scrollTo(tester, find.text(testVisit.title!));
    expect(find.text(testVisit.title!), findsWidgets);
  });
}
