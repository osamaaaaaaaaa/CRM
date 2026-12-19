import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/data/models.dart';
import 'package:rawafed_crm/screens/quotations/quotation_detail_screen.dart';
import 'package:rawafed_crm/screens/quotations/quotation_form_screen.dart';
import 'package:rawafed_crm/screens/quotations/quotations_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        quotations: empty ? const [] : const [testQuotation],
        dealRows: const [testDeal],
        stageRows: const [openStage, wonStage],
      );

  testWidgets('the quotation list shows the number and the buyer', (tester) async {
    await pumpScreen(tester, const QuotationsScreen(), api: api());

    expect(find.text(ArQuotations.title), findsOneWidget);
    expect(find.text(testQuotation.number), findsOneWidget);
    expect(find.text(testQuotation.buyerName), findsWidgets);
  });

  testWidgets('an empty quotation list says so', (tester) async {
    await pumpScreen(tester, const QuotationsScreen(), api: api(empty: true));

    expect(find.text(ArQuotations.empty), findsOneWidget);
  });

  testWidgets('the add button opens a new quotation', (tester) async {
    await pumpScreen(tester, const QuotationsScreen(), api: api());

    await tester.tap(find.byKey(const Key('quotations_add')));
    await settle(tester);

    expect(find.text(ArQuotations.newPageTitle), findsOneWidget);
  });

  testWidgets('a quotation is not saved without a buyer', (tester) async {
    final fake = api();
    await pumpScreen(tester, QuotationFormScreen(quotation: null), api: fake);

    await scrollToAndTap(tester, find.byKey(const Key('quotation_form_save')));

    expect(fake.writes, isEmpty);
    expect(find.text(ArQuotations.newPageTitle), findsOneWidget);
  });

  testWidgets('a quotation opens with its lines and its convert action', (tester) async {
    final accepted = FakeCrmApi(
      tenant: testTenant,
      session: testSession('owner'),
      quotations: const [
        Quotation(
          id: 'quotation-1',
          number: 'Q-2026-0001',
          buyerName: 'شركة النيل',
          status: 'accepted',
          totalMinor: 114000,
          subtotalMinor: 100000,
          vatMinor: 14000,
          discountMinor: 0,
          vatRateBp: 1400,
          issueDate: '2026-12-10',
          validUntil: '2026-12-31',
        ),
      ],
    );
    await pumpScreen(tester, const QuotationDetailScreen(quotationId: 'quotation-1'), api: accepted);

    expect(find.text('Q-2026-0001'), findsWidgets);
    await scrollTo(tester, find.text(ArQuotations.sectionLines));
    expect(find.text(ArQuotations.sectionLines), findsOneWidget);
    await scrollTo(tester, find.text(ArQuotations.convertButton));
    expect(find.text(ArQuotations.convertButton), findsWidgets);
  });
}
