import { describe, expect, it } from 'vitest';
import type { Invoice } from '../invoices/types';
import {
  agingBucket,
  buildCollectionsView,
  customerKey,
  daysBetweenKeys,
  daysLate,
  reconcileCollections,
} from './aging';

const TODAY = '2026-12-15';

/** The receipts behind a fixture: an invoice is collected because these rows exist. */
function receiptsOf(rows: readonly Invoice[]): Map<string, number> {
  return new Map(
    rows.filter((row) => row.status === 'paid').map((row) => [row.id, row.total_minor])
  );
}

function invoice(overrides: Partial<Invoice> & { id: string }): Invoice {
  return {
    tenant_id: 'tenant-1',
    created_by: 'user-1',
    owner_id: null,
    number: `INV-2026-${overrides.id}`,
    serial_year: 2026,
    serial_no: 1,
    status: 'sent',
    buyer_name: 'شركة النور',
    buyer_tax_number: null,
    buyer_address: null,
    seller_name: 'رَوافد',
    seller_tax_number: null,
    seller_address: null,
    company_id: null,
    contact_id: null,
    deal_id: null,
    issue_date: '2026-11-01',
    due_date: '2026-11-30',
    currency: 'EGP',
    discount_minor: 0,
    subtotal_minor: 100000,
    vat_minor: 14000,
    vat_rate_bp: 1400,
    quotation_id: null,
    void_reason: null,
    voided_at: null,
    voided_by: null,
    total_minor: 114000,
    paid_at: null,
    notes: null,
    eta_status: 'not_sent',
    eta_uuid: null,
    eta_submitted_at: null,
    created_at: '2026-11-01T09:00:00Z',
    updated_at: '2026-11-01T09:00:00Z',
    ...overrides,
  };
}

describe('daysBetweenKeys', () => {
  it('counts whole Cairo days between two date keys', () => {
    expect(daysBetweenKeys('2026-11-30', TODAY)).toBe(15);
    expect(daysBetweenKeys(TODAY, TODAY)).toBe(0);
    expect(daysBetweenKeys(TODAY, '2026-11-30')).toBe(-15);
  });

  it('is not disturbed by the Egyptian DST switch', () => {
    expect(daysBetweenKeys('2026-04-20', '2026-05-20')).toBe(30);
    expect(daysBetweenKeys('2026-09-20', '2026-10-20')).toBe(30);
  });
});

describe('daysLate and agingBucket', () => {
  it('puts a sent invoice in the bucket its due date earns', () => {
    const cases: [string, number, string][] = [
      ['2026-12-15', 0, 'not_due'],
      ['2026-12-16', 0, 'not_due'],
      ['2026-12-14', 1, 'late_1_30'],
      ['2026-11-15', 30, 'late_1_30'],
      ['2026-11-14', 31, 'late_31_60'],
      ['2026-10-16', 60, 'late_31_60'],
      ['2026-10-15', 61, 'late_60_plus'],
    ];
    for (const [due, expectedDays, expectedBucket] of cases) {
      const row = { status: 'sent', due_date: due };
      expect(daysLate(row, TODAY)).toBe(expectedDays);
      expect(agingBucket(row, TODAY)).toBe(expectedBucket);
    }
  });

  it('treats a sent invoice with no due date as not due yet', () => {
    const row = { status: 'sent', due_date: null };
    expect(daysLate(row, TODAY)).toBe(0);
    expect(agingBucket(row, TODAY)).toBe('not_due');
  });

  it('never counts a draft or a paid invoice as late', () => {
    expect(daysLate({ status: 'draft', due_date: '2026-01-01' }, TODAY)).toBe(0);
    expect(daysLate({ status: 'paid', due_date: '2026-01-01' }, TODAY)).toBe(0);
  });
});

describe('buildCollectionsView', () => {
  const invoices = [
    invoice({ id: 'a', due_date: '2026-12-10', total_minor: 114000 }),
    invoice({ id: 'b', due_date: '2026-11-01', total_minor: 228000 }),
    invoice({ id: 'c', due_date: '2026-12-31', total_minor: 114000 }),
    invoice({ id: 'd', status: 'paid', total_minor: 57000 }),
    invoice({ id: 'e', status: 'draft', total_minor: 99000 }),
    invoice({ id: 'f', buyer_name: '  شركة النور ', due_date: '2026-12-01', total_minor: 114000 }),
  ];

  it('leaves drafts out, counts the receipts as collected and keeps what is owed', () => {
    const view = buildCollectionsView(invoices, TODAY, receiptsOf(invoices));
    expect(view.draftCount).toBe(1);
    expect(view.paidCount).toBe(1);
    expect(view.collectedMinor).toBe(57000);
    expect(view.rows.map((row) => row.invoice.id)).toEqual(['a', 'b', 'c', 'f']);
  });

  it('splits the outstanding money into the four aging buckets', () => {
    const view = buildCollectionsView(invoices, TODAY, receiptsOf(invoices));
    const byBucket = Object.fromEntries(
      view.buckets.map((total) => [total.bucket, { count: total.count, minor: total.amountMinor }])
    );
    expect(byBucket.not_due).toEqual({ count: 1, minor: 114000 });
    expect(byBucket.late_1_30).toEqual({ count: 2, minor: 228000 });
    expect(byBucket.late_31_60).toEqual({ count: 1, minor: 228000 });
    expect(byBucket.late_60_plus).toEqual({ count: 0, minor: 0 });
    expect(view.outstandingMinor).toBe(570000);
    expect(view.overdueMinor).toBe(456000);
  });

  it('groups one customer written two ways and chases its most overdue invoice', () => {
    const view = buildCollectionsView(invoices, TODAY, receiptsOf(invoices));
    expect(view.customers).toHaveLength(1);
    const customer = view.customers[0];
    expect(customer).toBeDefined();
    if (!customer) return;
    expect(customer.key).toBe(customerKey('شركة النور'));
    expect(customer.invoiceCount).toBe(4);
    expect(customer.outstandingMinor).toBe(570000);
    expect(customer.maxDaysLate).toBe(44);
    expect(customer.oldestDueDate).toBe('2026-11-01');
    expect(customer.chaseInvoiceId).toBe('b');
  });

  it('orders customers by what they owe', () => {
    const view = buildCollectionsView(
      [
        invoice({ id: 'small', buyer_name: 'عميل صغير', total_minor: 1000 }),
        invoice({ id: 'big', buyer_name: 'عميل كبير', total_minor: 900000 }),
      ],
      TODAY
    );
    expect(view.customers.map((customer) => customer.name)).toEqual(['عميل كبير', 'عميل صغير']);
  });
});

describe('reconcileCollections', () => {
  const invoices = [
    invoice({ id: 'a', total_minor: 114000 }),
    invoice({ id: 'b', status: 'paid', total_minor: 228000 }),
    invoice({ id: 'c', status: 'draft', total_minor: 99000 }),
  ];

  it('passes when every non-draft invoice is counted once and the sums agree', () => {
    const view = buildCollectionsView(invoices, TODAY, receiptsOf(invoices));
    const check = reconcileCollections(invoices, view);
    expect(check.ok).toBe(true);
    expect(check.countedCount).toBe(2);
    expect(check.draftCount).toBe(1);
    expect(check.expectedMinor).toBe(342000);
    expect(check.countedMinor).toBe(342000);
    expect(check.missingIds).toEqual([]);
    expect(check.duplicateIds).toEqual([]);
  });

  it('names an invoice that fell out of the view', () => {
    const view = buildCollectionsView(invoices, TODAY, receiptsOf(invoices));
    const broken = { ...view, rows: view.rows.filter((row) => row.invoice.id !== 'a') };
    const check = reconcileCollections(invoices, broken);
    expect(check.ok).toBe(false);
    expect(check.missingIds).toEqual(['a']);
  });

  it('names an invoice counted twice', () => {
    const view = buildCollectionsView(invoices, TODAY, receiptsOf(invoices));
    const first = view.rows[0];
    expect(first).toBeDefined();
    if (!first) return;
    const broken = { ...view, rows: [...view.rows, first] };
    const check = reconcileCollections(invoices, broken);
    expect(check.ok).toBe(false);
    expect(check.duplicateIds).toEqual(['a']);
  });

  it('fails when the outstanding figure drifts from the invoices it was built from', () => {
    const view = buildCollectionsView(invoices, TODAY, receiptsOf(invoices));
    const broken = { ...view, outstandingMinor: view.outstandingMinor + 1 };
    expect(reconcileCollections(invoices, broken).ok).toBe(false);
  });
});
