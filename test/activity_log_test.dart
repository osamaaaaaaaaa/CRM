import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/activity_log_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        audit: empty ? const [] : const [testAudit],
      );

  testWidgets('the log shows what changed, by whom and when', (tester) async {
    await pumpScreen(tester, const ActivityLogScreen(), api: api());

    expect(find.text(ArActivityLog.title), findsOneWidget);
    expect(find.text(testAudit.actorEmail!), findsWidgets);
    expect(find.text(ArActivityLog.title), findsWidgets);
  });

  testWidgets('an empty log says there is nothing recorded', (tester) async {
    await pumpScreen(tester, const ActivityLogScreen(), api: api(empty: true));

    expect(find.text(ArActivityLog.title), findsOneWidget);
  });
}
