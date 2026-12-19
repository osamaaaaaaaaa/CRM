import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/companies/companies_screen.dart';
import 'package:rawafed_crm/screens/companies/company_detail_screen.dart';
import 'package:rawafed_crm/screens/companies/company_form_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        companyRows: empty ? const [] : const [testCompany],
        contactRows: const [testContact],
      );

  testWidgets('the company list shows the company', (tester) async {
    await pumpScreen(tester, const CompaniesScreen(), api: api());

    expect(find.text(ArCompanies.title), findsOneWidget);
    expect(find.text(testCompany.name), findsOneWidget);
  });

  testWidgets('an empty company list says so', (tester) async {
    await pumpScreen(tester, const CompaniesScreen(), api: api(empty: true));

    expect(find.text(ArCompanies.empty), findsOneWidget);
  });

  testWidgets('the company form refuses an empty name', (tester) async {
    final fake = api();
    await pumpScreen(tester, const CompanyFormScreen(), api: fake);

    await scrollToAndTap(tester, find.byKey(const Key('company_form_save')));
    await settle(tester);

    expect(find.text(ArValidation.required_), findsWidgets);
    expect(fake.writes, isEmpty);
  });

  testWidgets('saving a company writes it', (tester) async {
    final fake = api();
    await pumpScreen(tester, const CompanyFormScreen(), api: fake);

    await tester.enterText(find.byKey(const Key('company_name')), 'شركة جديدة');
    await scrollToAndTap(tester, find.byKey(const Key('company_form_save')));
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('createCompany:')), isTrue);
  });

  testWidgets('a company opens with its tabs', (tester) async {
    await pumpScreen(tester, const CompanyDetailScreen(companyId: 'company-1'), api: api());

    expect(find.text(testCompany.name), findsWidgets);
    expect(find.text(ArCompanies.contactsTabTitle), findsOneWidget);
    expect(find.text(testContact.name), findsOneWidget);
  });
}
