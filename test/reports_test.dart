import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/reports/reports_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api() => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        leads: const [testLead, secondLead],
        dealRows: const [testDeal],
        stageRows: const [openStage, wonStage],
      );

  testWidgets('reports shows its period and its headline numbers', (tester) async {
    await pumpScreen(tester, const ReportsScreen(), api: api());

    expect(find.text(ArReports.title), findsOneWidget);
    expect(find.text(ArReports.kpiLeads), findsWidgets);
    expect(find.text(ArReports.kpiOpenValue), findsWidgets);
  });

  testWidgets('the funnel and the source split are on the same page', (tester) async {
    await pumpScreen(tester, const ReportsScreen(), api: api());

    await scrollTo(tester, find.text(ArReports.funnelTitle));
    expect(find.text(ArReports.funnelTitle), findsOneWidget);
    await scrollTo(tester, find.text(ArReports.sourceTitle));
    expect(find.text(ArReports.sourceTitle), findsOneWidget);
  });

  testWidgets('a company with no records gets the empty line', (tester) async {
    final empty = FakeCrmApi(tenant: testTenant, session: testSession('owner'));
    await pumpScreen(tester, const ReportsScreen(), api: empty);

    await scrollTo(tester, find.text(ArReports.emptyRange));
    expect(find.text(ArReports.emptyRange), findsOneWidget);
  });
}
