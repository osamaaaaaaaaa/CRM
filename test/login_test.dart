import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/login_screen.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  Widget login(FakeCrmApi api) => MaterialApp(
        locale: const Locale('ar', 'EG'),
        home: LoginScreen(api: api, onSignedIn: (_) async {}),
      );

  testWidgets('the sign-in screen renders its own words', (tester) async {
    await tester.pumpWidget(login(FakeCrmApi(tenant: testTenant)));
    await settle(tester);

    expect(find.text(ArAuth.signInTitle), findsOneWidget);
    expect(find.byKey(const Key('login_email')), findsOneWidget);
    expect(find.byKey(const Key('login_password')), findsOneWidget);
    expect(find.text(ArAuth.signInButton), findsOneWidget);
  });

  testWidgets('an empty form is refused before it reaches the server', (tester) async {
    final api = FakeCrmApi(tenant: testTenant);
    await tester.pumpWidget(login(api));
    await settle(tester);

    await tester.tap(find.byKey(const Key('login_submit')));
    await settle(tester);

    expect(find.text(ArValidation.invalidEmail), findsOneWidget);
    expect(find.text(ArValidation.minPassword), findsOneWidget);
    expect(api.writes, isEmpty);
  });

  testWidgets('a wrong password shows the product sentence, not a crash', (tester) async {
    final api = FakeCrmApi(
      tenant: testTenant,
      signInError: const AuthException('Invalid login credentials', code: 'invalid_credentials'),
    );
    await tester.pumpWidget(login(api));
    await settle(tester);

    await tester.enterText(find.byKey(const Key('login_email')), 'owner@rawafed.test');
    await tester.enterText(find.byKey(const Key('login_password')), 'secret123');
    await tester.tap(find.byKey(const Key('login_submit')));
    await settle(tester);

    expect(find.byKey(const Key('login_error')), findsOneWidget);
    expect(find.text(ArAuthErrors.wrongCredentials), findsOneWidget);
    expect(find.text(ArAuthErrors.unreachable), findsNothing);
  });

  testWidgets('a phone with no connection gets the connection sentence', (tester) async {
    final api = FakeCrmApi(
      tenant: testTenant,
      signInError: const SocketException('Failed host lookup'),
    );
    await tester.pumpWidget(login(api));
    await settle(tester);

    await tester.enterText(find.byKey(const Key('login_email')), 'owner@rawafed.test');
    await tester.enterText(find.byKey(const Key('login_password')), 'secret123');
    await tester.tap(find.byKey(const Key('login_submit')));
    await settle(tester);

    expect(find.text(ArAuthErrors.unreachable), findsOneWidget);
    expect(find.text(ArAuthErrors.wrongCredentials), findsNothing);
  });

  testWidgets('a good sign-in calls the backend once', (tester) async {
    final api = FakeCrmApi(tenant: testTenant);
    await tester.pumpWidget(login(api));
    await settle(tester);

    await tester.enterText(find.byKey(const Key('login_email')), 'owner@rawafed.test');
    await tester.enterText(find.byKey(const Key('login_password')), 'secret123');
    await tester.tap(find.byKey(const Key('login_submit')));
    await settle(tester);

    expect(api.writes, ['signIn:owner@rawafed.test']);
    expect(find.byKey(const Key('login_error')), findsNothing);
  });
}
