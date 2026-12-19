import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/activities/activities_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        activities: empty ? const [] : const [openTask],
        leads: const [testLead],
      );

  testWidgets('the activity list shows the task and its tabs', (tester) async {
    await pumpScreen(tester, const ActivitiesScreen(), api: api());

    expect(find.text(ArActivities.title), findsOneWidget);
    expect(find.text(openTask.subject), findsOneWidget);
    expect(find.text(ArActivities.tabToday), findsOneWidget);
    expect(find.text(ArActivities.tabOverdue), findsOneWidget);
  });

  testWidgets('an empty list says so', (tester) async {
    await pumpScreen(tester, const ActivitiesScreen(), api: api(empty: true));

    expect(find.text(ArActivities.empty), findsOneWidget);
  });

  testWidgets('a new activity is refused without a subject', (tester) async {
    final fake = api();
    await pumpScreen(tester, const ActivitiesScreen(), api: fake);

    await tester.tap(find.byKey(const Key('activities_add')));
    await settle(tester);

    expect(find.text(ArActivities.newPageTitle), findsWidgets);
    await scrollToAndTap(tester, find.text(ArCommon.save));
    await settle(tester);

    expect(find.text(ArValidation.required_), findsWidgets);
    expect(fake.writes, isEmpty);
  });

  testWidgets('a new activity is written when it has a subject', (tester) async {
    final fake = api();
    await pumpScreen(tester, const ActivitiesScreen(), api: fake);

    await tester.tap(find.byKey(const Key('activities_add')));
    await settle(tester);

    await tester.enterText(find.byKey(const Key('activity_subject')), 'مكالمة متابعة');
    await scrollToAndTap(tester, find.text(ArCommon.save));
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('createActivity:')), isTrue);
  });
}
