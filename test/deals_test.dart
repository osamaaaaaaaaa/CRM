import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/deals/deal_detail_screen.dart';
import 'package:rawafed_crm/screens/deals/deal_form_screen.dart';
import 'package:rawafed_crm/screens/deals/deals_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        dealRows: empty ? const [] : const [testDeal],
        stageRows: const [openStage, wonStage],
        dealTotals: testDealTotals,
        activities: const [openTask],
      );

  testWidgets('the board shows the stages and the deal that sits in one', (tester) async {
    await pumpScreen(tester, const DealsScreen(), api: api());

    expect(find.text(ArDeals.title), findsOneWidget);
    expect(find.text(openStage.name), findsWidgets);
    expect(find.text(testDeal.title), findsOneWidget);
    expect(find.text(ArDeals.kpiOpenTotal), findsOneWidget);
  });

  testWidgets('an empty pipeline says so', (tester) async {
    await pumpScreen(tester, const DealsScreen(), api: api(empty: true));

    expect(find.text(ArDeals.empty), findsWidgets);
  });

  testWidgets('the add button opens the new deal form', (tester) async {
    await pumpScreen(tester, const DealsScreen(), api: api());

    await tester.tap(find.byKey(const Key('deals_add')));
    await settle(tester);

    expect(find.text(ArDeals.newPageTitle), findsOneWidget);
  });

  testWidgets('the deal form refuses an empty title and a broken amount', (tester) async {
    final fake = api();
    await pumpScreen(tester, const DealFormScreen(stageId: 'stage-1'), api: fake);

    await tester.enterText(find.byKey(const Key('deal_amount')), 'abc');
    await scrollToAndTap(tester, find.byKey(const Key('deal_form_save')));
    await settle(tester);

    expect(find.text(ArValidation.required_), findsWidgets);
    expect(fake.writes, isEmpty);
  });

  testWidgets('saving a new deal writes it', (tester) async {
    final fake = api();
    await pumpScreen(tester, const DealFormScreen(stageId: 'stage-1'), api: fake);

    await tester.enterText(find.byKey(const Key('deal_title')), 'صفقة جديدة');
    await tester.enterText(find.byKey(const Key('deal_amount')), '250000');
    await scrollToAndTap(tester, find.byKey(const Key('deal_form_save')));
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('createDeal:')), isTrue);
  });

  testWidgets('a deal opens with its value and its activity timeline', (tester) async {
    await pumpScreen(tester, const DealDetailScreen(dealId: 'deal-1'), api: api());

    expect(find.text(testDeal.title), findsWidgets);
    expect(find.text(ArDeals.amountLabel), findsOneWidget);
    expect(find.text(ArLeads.timelineTitle), findsOneWidget);
  });
}
