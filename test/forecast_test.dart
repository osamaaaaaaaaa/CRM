import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/forecast/forecast_screen.dart';
import 'package:rawafed_crm/ui/cards.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api() => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        dealRows: const [testDeal],
        stageRows: const [openStage, wonStage],
        invoices: const [testInvoice],
      );

  testWidgets('forecast shows the target and the weighted pipeline', (tester) async {
    await pumpScreen(tester, const ForecastScreen(), api: api());

    expect(find.text(ArForecast.title), findsOneWidget);
    expect(find.text(ArForecast.kpiForecast), findsWidgets);
    expect(find.text(ArForecast.kpiTarget), findsWidgets);
  });

  testWidgets('the stage split and the cash view are on the page', (tester) async {
    await pumpScreen(tester, const ForecastScreen(), api: api());

    await scrollTo(tester, find.text(ArForecast.stageTitle));
    expect(find.text(ArForecast.stageTitle), findsOneWidget);
    await scrollTo(tester, find.text(ArForecast.targetsTitle));
    expect(find.text(ArForecast.targetsTitle), findsOneWidget);
  });

  testWidgets('a target is saved from the owner account', (tester) async {
    final fake = FakeCrmApi(
      tenant: testTenant,
      session: testSession('owner'),
      dealRows: const [testOwnedDeal],
      stageRows: const [openStage, wonStage],
      members: const [testMember],
    );
    await pumpScreen(tester, const ForecastScreen(), api: fake);

    await scrollTo(tester, find.text('أسامة'));
    await tester.pump();
    await tester.tap(
      find.ancestor(of: find.text('أسامة'), matching: find.byType(AppCard)).first,
    );
    await settle(tester);

    expect(find.byKey(const Key('target_amount')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('target_amount')), '500000');
    await tester.tap(find.text(ArForecast.saveTarget));
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('saveTarget:')), isTrue);
  });
}
