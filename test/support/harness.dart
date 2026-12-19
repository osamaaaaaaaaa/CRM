import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:rawafed_crm/core/theme.dart';
import 'package:rawafed_crm/data/models.dart';
import 'package:rawafed_crm/ui/scope.dart';

import 'fake_api.dart';
import 'fixtures.dart';

/// Puts a screen inside the frame it runs in: the app's theme, Arabic, right to left, and the
/// scope that carries the backend and the signed-in person. A test drives the real screen.
Widget wrapScreen(
  Widget child, {
  FakeCrmApi? api,
  Tenant? tenant,
  String role = 'owner',
  bool signedOut = false,
}) {
  final fake = api ?? FakeCrmApi(tenant: tenant ?? testTenant, session: testSession(role));
  // The scope wraps the app, exactly as it does in lib/app.dart, so a sheet opened on top of
  // a screen still finds the backend.
  return AppScope(
    api: fake,
    session: testSession(role),
    tenant: tenant ?? testTenant,
    onSignedOut: () async {},
    onRefreshTenant: () async {},
    child: MaterialApp(
    theme: buildTheme(),
    locale: const Locale('ar', 'EG'),
    supportedLocales: const [Locale('ar', 'EG'), Locale('ar')],
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    builder: (context, inner) => Directionality(
      textDirection: TextDirection.rtl,
      child: inner ?? const SizedBox.shrink(),
    ),
      home: child,
    ),
  );
}

/// Lets a screen's first load land. A plain pumpAndSettle never returns while a spinner is
/// on screen, and a spinner is what a loading screen shows, so the tests pump a few frames.
Future<void> settle(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 400));
  await tester.pump(const Duration(milliseconds: 400));
}

/// Arabic month names are loaded once for every test file, because the screens format dates.
void setUpArabicDates() {
  setUpAll(() async {
    await initializeDateFormatting('ar_EG');
  });
}

/// Pumps a screen on a phone-sized surface, which is what these screens are designed for.
/// The default test surface is short enough to push half a screen out of the tree.
Future<void> pumpScreen(
  WidgetTester tester,
  Widget child, {
  FakeCrmApi? api,
  Tenant? tenant,
  String role = 'owner',
}) async {
  tester.view.physicalSize = const Size(1080, 5400);
  tester.view.devicePixelRatio = 3.0;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(wrapScreen(child, api: api, tenant: tenant, role: role));
  await settle(tester);
}

/// Scrolls the screen's vertical list until the finder is built, which a lazy list needs
/// before a test can look at something below the first screenful.
Future<Finder> scrollTo(WidgetTester tester, Finder finder, {int maxDrags = 12}) async {
  for (final element in find.byType(Scrollable).evaluate()) {
    final state = (element as StatefulElement).state as ScrollableState;
    if (state.position.axis != Axis.vertical) continue;
    var offset = state.position.pixels;
    while (finder.evaluate().isEmpty && offset < state.position.maxScrollExtent) {
      offset = (offset + 260).clamp(0, state.position.maxScrollExtent);
      state.position.jumpTo(offset);
      await tester.pump();
    }
    if (finder.evaluate().isNotEmpty) break;
  }
  return finder;
}

/// Scrolls to a control and taps it.
Future<void> scrollToAndTap(WidgetTester tester, Finder finder, {int maxDrags = 10}) async {
  await scrollTo(tester, finder, maxDrags: maxDrags);
  await tester.ensureVisible(finder);
  await tester.pump(const Duration(milliseconds: 150));
  await tester.tap(finder);
  await settle(tester);
}

/// Reveals an action in a sideways action row by moving that row's own scroll position.
Future<Finder> revealInActionRow(WidgetTester tester, Finder finder) async {
  for (final element in find.byType(Scrollable).evaluate()) {
    final state = (element as StatefulElement).state as ScrollableState;
    if (state.position.axis != Axis.horizontal) continue;
    var offset = state.position.pixels;
    while (finder.evaluate().isEmpty && offset < state.position.maxScrollExtent) {
      offset = (offset + 120).clamp(0, state.position.maxScrollExtent);
      state.position.jumpTo(offset);
      await tester.pump();
    }
    if (finder.evaluate().isNotEmpty) break;
  }
  return finder;
}
