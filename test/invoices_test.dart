import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:rawafed_crm/screens/invoices/invoice_detail_screen.dart';
import 'package:rawafed_crm/screens/invoices/invoices_screen.dart';

import 'support/fake_api.dart';
import 'support/fixtures.dart';
import 'support/harness.dart';

void main() {
  setUpArabicDates();

  FakeCrmApi api({bool empty = false}) => FakeCrmApi(
        tenant: testTenant,
        session: testSession('owner'),
        invoices: empty ? const [] : const [testInvoice],
        dealRows: const [testDeal],
      );

  testWidgets('the invoice list shows the number and the buyer', (tester) async {
    await pumpScreen(tester, const InvoicesScreen(), api: api());

    expect(find.text(ArInvoices.title), findsOneWidget);
    expect(find.text(testInvoice.number), findsOneWidget);
    expect(find.text(testInvoice.buyerName), findsWidgets);
  });

  testWidgets('an empty invoice list says so', (tester) async {
    await pumpScreen(tester, const InvoicesScreen(), api: api(empty: true));

    expect(find.text(ArInvoices.empty), findsOneWidget);
  });

  testWidgets('the add button opens a new invoice', (tester) async {
    await pumpScreen(tester, const InvoicesScreen(), api: api());

    await tester.tap(find.byKey(const Key('invoices_add')));
    await settle(tester);

    expect(find.text(ArInvoices.newPageTitle), findsOneWidget);
  });

  testWidgets('an invoice opens with its balance and its payments', (tester) async {
    await pumpScreen(tester, const InvoiceDetailScreen(invoiceId: 'invoice-1'), api: api());

    expect(find.text(testInvoice.number), findsWidgets);
    expect(find.text(ArInvoices.totalLabel), findsWidgets);
  });

  testWidgets('recording a payment asks for an amount first', (tester) async {
    final fake = api();
    await pumpScreen(tester, const InvoiceDetailScreen(invoiceId: 'invoice-1'), api: fake);

    await tester.tap(find.text(ArInvoices.recordPaymentButton).first);
    await settle(tester);

    expect(find.byKey(const Key('payment_amount')), findsOneWidget);

    await tester.enterText(find.byKey(const Key('payment_amount')), '1000');
    await tester.tap(find.byType(FilledButton).last);
    await settle(tester);

    expect(fake.writes.any((write) => write.startsWith('recordPayment:')), isTrue);
  });
}
