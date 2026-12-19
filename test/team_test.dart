import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/team/team_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        members: empty ? const [] : const [testMember],
      );

  testWidgets('the team screen lists the people and their roles', (tester) async {
    await pumpScreen(tester, const TeamScreen(), api: api());

    expect(find.text(ArTeam.title), findsWidgets);
    expect(find.text(testMember.displayName ?? 'أسامة'), findsWidgets);
    expect(find.text('owner@rawafed.test'), findsWidgets);
  });

  testWidgets('the invite sheet asks for an email and writes an invite', (tester) async {
    final fake = api();
    await pumpScreen(tester, const TeamScreen(), api: fake);

    await tester.tap(find.byKey(const Key('team_invite')));
    await settle(tester);

    expect(find.text(ArTeam.inviteSheetSubtitle), findsWidgets);
    await tester.enterText(find.byKey(const Key('invite_name')), 'عضو جديد');
    await tester.enterText(find.byKey(const Key('invite_email')), 'new@rawafed.test');
    await tester.tap(find.byType(FilledButton).last);
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('createInvite:')), isTrue);
  });

  testWidgets('the invite sheet refuses a broken email', (tester) async {
    final fake = api();
    await pumpScreen(tester, const TeamScreen(), api: fake);

    await tester.tap(find.byKey(const Key('team_invite')));
    await settle(tester);

    await tester.enterText(find.byKey(const Key('invite_email')), 'not-an-email');
    await tester.tap(find.byType(FilledButton).last);
    await settle(tester);

    expect(fake.writes, isEmpty);
  });
}
