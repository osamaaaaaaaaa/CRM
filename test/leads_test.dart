import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/leads/lead_detail_screen.dart';
import 'package:rawafed_crm/screens/leads/lead_form_screen.dart';
import 'package:rawafed_crm/screens/leads/leads_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi apiWith({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        leads: empty ? const [] : const [testLead, secondLead],
        activities: const [openTask],
      );

  testWidgets('the leads list shows the totals strip and the rows', (tester) async {
    await pumpScreen(tester, const LeadsScreen(), api: apiWith());

    expect(find.text(testLead.name), findsOneWidget);
    expect(find.text(secondLead.name), findsOneWidget);
    expect(find.text(ArLeads.totalLabel), findsOneWidget);
    expect(find.text(ArLeads.potentialValueLabel), findsOneWidget);
    expect(find.byKey(const Key('leads_add')), findsOneWidget);
  });

  testWidgets('an empty book says so instead of showing a blank list', (tester) async {
    await pumpScreen(tester, const LeadsScreen(), api: apiWith(empty: true));

    expect(find.text(ArLeads.empty), findsOneWidget);
  });

  testWidgets('a viewer gets no add button and no floating action', (tester) async {
    await pumpScreen(tester, const LeadsScreen(), api: apiWith(), role: 'viewer');

    expect(find.byKey(const Key('leads_add')), findsNothing);
    expect(find.byType(FloatingActionButton), findsNothing);
    expect(find.text(ArSettings.readOnlyNotice), findsOneWidget);
  });

  testWidgets('searching asks the backend for the term', (tester) async {
    final api = apiWith();
    await pumpScreen(tester, const LeadsScreen(), api: api);

    await tester.enterText(find.byKey(const Key('leads_search')), 'أحمد');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await settle(tester);

    expect(find.text(testLead.name), findsOneWidget);
    expect(find.text(secondLead.name), findsNothing);
  });

  testWidgets('the lead form refuses an empty name and a broken email', (tester) async {
    final api = apiWith();
    await pumpScreen(tester, const LeadFormScreen(), api: api);

    await tester.enterText(find.byKey(const Key('lead_email')), 'not-an-address');
    await tester.tap(find.byKey(const Key('lead_form_save_top')));
    await settle(tester);

    expect(find.text(ArValidation.required_), findsOneWidget);
    expect(find.text(ArValidation.invalidEmail), findsOneWidget);
    expect(api.writes, isEmpty);
  });

  testWidgets('saving a new lead writes it', (tester) async {
    final api = apiWith();
    await pumpScreen(tester, const LeadFormScreen(), api: api);

    await tester.enterText(find.byKey(const Key('lead_name')), 'ليد جديد');
    await tester.tap(find.byKey(const Key('lead_form_save_top')));
    await settle(tester);

    expect(api.writes.any((write) => write.startsWith('createLead:ليد جديد')), isTrue);
  });

  testWidgets('a lead opens with the row of actions it is worked with', (tester) async {
    await pumpScreen(tester, const LeadDetailScreen(leadId: 'lead-1'), api: apiWith());

    expect(find.text(testLead.name), findsWidgets);
    expect(find.text(ArLeads.callAction), findsOneWidget);
    expect(find.text(ArCommon.whatsapp), findsOneWidget);
    expect(find.text(ArCommon.email), findsOneWidget);
  });

  testWidgets('converting a lead asks what to include, then calls the function', (tester) async {
    final api = apiWith();
    await pumpScreen(tester, const LeadDetailScreen(leadId: 'lead-1'), api: api);

    // The action row scrolls sideways, right to left, so the last actions sit to the right.
    await tester.dragUntilVisible(
      find.text(ArLeads.convertAction),
      find.text(ArLeads.callAction),
      const Offset(120, 0),
    );
    await settle(tester);
    await tester.tap(find.text(ArLeads.convertAction));
    await settle(tester);

    expect(find.text(ArLeads.convertCreateCompany), findsOneWidget);
    await tester.tap(find.text(ArLeads.convertConfirmButton));
    await settle(tester);

    expect(api.writes.any((write) => write.startsWith('convertLead:lead-1')), isTrue);
  });
}
