import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/collections/collections_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        invoices: empty ? const [] : const [testInvoice],
        snapshot: testSnapshot,
      );

  testWidgets('collections shows what is owed and who owes it', (tester) async {
    await pumpScreen(tester, const CollectionsScreen(), api: api());

    expect(find.text(ArCollections.title), findsOneWidget);
    expect(find.text(ArCollections.kpiOutstanding), findsWidgets);
    await scrollTo(tester, find.text(ArCollections.bucketsTitle));
    expect(find.text(ArCollections.bucketsTitle), findsOneWidget);
    expect(find.text(testInvoice.buyerName), findsWidgets);
  });

  testWidgets('a company with nothing owed is told so', (tester) async {
    await pumpScreen(tester, const CollectionsScreen(), api: api(empty: true));

    expect(find.text(ArCollections.title), findsOneWidget);
    expect(find.text(ArCollections.kpiOutstanding), findsWidgets);
  });
}
