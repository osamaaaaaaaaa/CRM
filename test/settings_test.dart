import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/settings/settings_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api() => FakeCrmApi(tenant: testTenant, session: testSession('owner'));

  testWidgets('settings shows the company as it is stored', (tester) async {
    await pumpScreen(tester, const SettingsScreen(), api: api());

    expect(find.text(ArSettings.title), findsOneWidget);
    expect(find.text(ArSettings.sectionIdentity), findsOneWidget);
    expect(find.text(testTenant.name), findsOneWidget);
  });

  testWidgets('a saved company change is written', (tester) async {
    final fake = api();
    await pumpScreen(tester, const SettingsScreen(), api: fake);

    // The identity block is read-only on the page; the company is edited in its own sheet.
    await tester.tap(find.text(ArCommon.edit).first);
    await settle(tester);

    expect(find.byKey(const Key('tenant_name')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('tenant_name')), 'شركة اختبار ٢');
    await tester.tap(find.text(ArSettings.saveCompanyButton).last);
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('updateTenant:')), isTrue);
  });

  testWidgets('the sign out button is on the page for an owner', (tester) async {
    await pumpScreen(tester, const SettingsScreen(), api: api());

    await scrollTo(tester, find.byKey(const Key('settings_sign_out')));
    expect(find.byKey(const Key('settings_sign_out')), findsOneWidget);
  });
}
