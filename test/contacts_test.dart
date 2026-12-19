import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/contacts/contact_detail_screen.dart';
import 'package:rawafed_crm/screens/contacts/contact_form_screen.dart';
import 'package:rawafed_crm/screens/contacts/contacts_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        contactRows: empty ? const [] : const [testContact],
        companyRows: const [testCompany],
      );

  testWidgets('the contact list shows the person and where they work', (tester) async {
    await pumpScreen(tester, const ContactsScreen(), api: api());

    expect(find.text(ArContacts.title), findsOneWidget);
    expect(find.text(testContact.name), findsOneWidget);
    expect(find.text(testContact.jobTitle!), findsOneWidget);
  });

  testWidgets('an empty contact book says so', (tester) async {
    await pumpScreen(tester, const ContactsScreen(), api: api(empty: true));

    expect(find.text(ArContacts.empty), findsOneWidget);
  });

  testWidgets('the contact form refuses an empty name', (tester) async {
    final fake = api();
    await pumpScreen(tester, const ContactFormScreen(), api: fake);

    await scrollToAndTap(tester, find.byKey(const Key('contact_form_save')));
    await settle(tester);

    expect(find.text(ArValidation.required_), findsWidgets);
    expect(fake.writes, isEmpty);
  });

  testWidgets('saving a contact writes it', (tester) async {
    final fake = api();
    await pumpScreen(tester, const ContactFormScreen(), api: fake);

    await tester.enterText(find.byKey(const Key('contact_name')), 'شخص جديد');
    await scrollToAndTap(tester, find.byKey(const Key('contact_form_save')));
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('createContact:')), isTrue);
  });

  testWidgets('a contact opens with the ways to reach them', (tester) async {
    await pumpScreen(tester, const ContactDetailScreen(contactId: 'contact-1'), api: api());

    expect(find.text(testContact.name), findsWidgets);
    expect(find.text(ArContacts.phoneLabel), findsOneWidget);
    expect(find.text(ArLeads.callAction), findsOneWidget);
    expect(find.text(ArCommon.whatsapp), findsOneWidget);
  });
}
