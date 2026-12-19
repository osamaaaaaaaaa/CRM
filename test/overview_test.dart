import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/overview/overview_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api() => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        snapshot: testSnapshot,
        leadCounts: testLeadCounts,
        dealTotals: testDealTotals,
        leads: const [testLead],
        dealRows: const [testDeal],
        stageRows: const [openStage, wonStage],
        activities: const [openTask],
      );

  testWidgets('the dashboard shows the numbers the owner opens it for', (tester) async {
    await pumpScreen(tester, const OverviewScreen(), api: api());

    expect(find.text(ArOverview.title), findsOneWidget);
    expect(find.text(ArOverview.kpiOpenPipeline), findsWidgets);
    expect(find.text(ArOverview.kpiWeightedForecast), findsOneWidget);
    expect(find.text(ArOverview.kpiWonRevenue), findsOneWidget);
    expect(find.text(ArOverview.kpiActiveTasks), findsOneWidget);
    await scrollTo(tester, find.text(ArOverview.chartPipelineTitle));
    expect(find.text(ArOverview.chartPipelineTitle), findsOneWidget);
  });

  testWidgets('the dashboard lists the newest leads and the next tasks', (tester) async {
    await pumpScreen(tester, const OverviewScreen(), api: api());

    await scrollTo(tester, find.text(ArOverview.recentLeadsTitle));
    expect(find.text(ArOverview.recentLeadsTitle), findsOneWidget);
    expect(find.text(testLead.name), findsOneWidget);
    expect(find.text(openTask.subject), findsOneWidget);
    expect(find.text(ArOverview.viewAllLeads), findsOneWidget);
  });

  testWidgets('a company with no leads yet gets the empty line, not a blank card', (tester) async {
    final empty = FakeCrmApi(
      tenant: testTenant,
      session: testSession('owner'),
      snapshot: testSnapshot,
    );
    await pumpScreen(tester, const OverviewScreen(), api: empty);

    await scrollTo(tester, find.text(ArLeads.empty));
    expect(find.text(ArLeads.empty), findsOneWidget);
  });

  testWidgets('the quick add button opens the lead form', (tester) async {
    await pumpScreen(tester, const OverviewScreen(), api: api());

    await tester.tap(find.byKey(const Key('overview_add_lead')));
    await settle(tester);

    expect(find.text(ArLeads.newPageTitle), findsOneWidget);
  });
}
