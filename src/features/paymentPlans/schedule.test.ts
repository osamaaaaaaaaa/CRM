import { describe, expect, it } from 'vitest';
import type { Invoice } from '../invoices/types';
import {
  addMonthsKey,
  buildSchedule,
  frequencyMonths,
  rowTotalMinor,
  summarisePlan,
  vatMinor,
} from './schedule';
import type { Installment, PaymentPlanInput } from './types';

const TODAY = '2026-12-20';

function input(overrides: Partial<PaymentPlanInput> = {}): PaymentPlanInput {
  return {
    totalMinor: 1_200_000,
    downPaymentMinor: 300_000,
    installmentsCount: 6,
    frequency: 'monthly',
    startDate: '2026-12-31',
    vatRateBp: 0,
    notes: null,
    ...overrides,
  };
}

function installment(overrides: Partial<Installment> & { seq: number }): Installment {
  return {
    id: `inst-${overrides.seq}`,
    tenant_id: 'tenant-1',
    plan_id: 'plan-1',
    kind: overrides.seq === 0 ? 'down_payment' : 'installment',
    due_date: '2026-12-31',
    amount_minor: 100_000,
    invoice_id: null,
    created_at: '2026-12-20T09:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
    ...overrides,
  };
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
    buyer_name: 'شركة النيل',
    buyer_tax_number: null,
    buyer_address: null,
    seller_name: 'رَوافد',
    seller_tax_number: null,
    seller_address: null,
    company_id: null,
    contact_id: null,
    deal_id: 'deal-1',
    issue_date: '2026-12-20',
    due_date: '2026-12-31',
    currency: 'EGP',
    discount_minor: 0,
    subtotal_minor: 100_000,
    vat_minor: 0,
    vat_rate_bp: 0,
    quotation_id: null,
    void_reason: null,
    voided_at: null,
    voided_by: null,
    total_minor: 100_000,
    paid_at: null,
    notes: null,
    eta_status: 'not_sent',
    eta_uuid: null,
    eta_submitted_at: null,
    created_at: '2026-12-20T09:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
    ...overrides,
  };
}

describe('frequencyMonths', () => {
  it('maps the three frequencies to their month step', () => {
    expect(frequencyMonths('monthly')).toBe(1);
    expect(frequencyMonths('quarterly')).toBe(3);
    expect(frequencyMonths('yearly')).toBe(12);
  });
});

describe('addMonthsKey', () => {
  it('keeps the day of the month', () => {
    expect(addMonthsKey('2026-12-20', 1)).toBe('2027-01-20');
    expect(addMonthsKey('2026-12-20', 3)).toBe('2027-03-20');
    expect(addMonthsKey('2026-12-20', 12)).toBe('2027-12-20');
  });

  it('clamps a month-end start date to the last day of a shorter month, like the database', () => {
    expect(addMonthsKey('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsKey('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonthsKey('2026-08-31', 1)).toBe('2026-09-30');
    expect(addMonthsKey('2026-01-31', 1)).toBe('2026-02-28');
  });

  it('crosses the year boundary in both directions it is used', () => {
    expect(addMonthsKey('2026-11-30', 2)).toBe('2027-01-30');
    expect(addMonthsKey('2026-11-30', 14)).toBe('2028-01-30');
  });

  it('leaves an unreadable value alone instead of inventing a date', () => {
    expect(addMonthsKey('', 3)).toBe('');
    expect(addMonthsKey('not-a-date', 3)).toBe('not-a-date');
  });
});

describe('buildSchedule', () => {
  it('sums to the contract total exactly, with the remainder on the last installment', () => {
    const preview = buildSchedule(
      input({ totalMinor: 1_000_000, downPaymentMinor: 250_000, installmentsCount: 3 })
    );
    expect(preview.rows.map((row) => row.amountMinor)).toEqual([
      250_000, 250_000, 250_000, 250_000,
    ]);
    expect(preview.netTotalMinor).toBe(1_000_000);

    const uneven = buildSchedule(
      input({ totalMinor: 1_000_000, downPaymentMinor: 100_000, installmentsCount: 7 })
    );
    const installments = uneven.rows.filter((row) => row.kind === 'installment');
    expect(installments.map((row) => row.amountMinor)).toEqual([
      128_571, 128_571, 128_571, 128_571, 128_571, 128_571, 128_574,
    ]);
    expect(uneven.netTotalMinor).toBe(1_000_000);
  });

  it('puts the down payment first, due on the start date', () => {
    const preview = buildSchedule(input());
    const first = preview.rows[0];
    expect(first).toEqual({
      seq: 0,
      kind: 'down_payment',
      dueDate: '2026-12-31',
      amountMinor: 300_000,
    });
  });

  it('starts the installments at 1 when there is no down payment', () => {
    const preview = buildSchedule(input({ downPaymentMinor: 0, installmentsCount: 2 }));
    expect(preview.rows.map((row) => row.seq)).toEqual([1, 2]);
    expect(preview.rows.every((row) => row.kind === 'installment')).toBe(true);
    expect(preview.netTotalMinor).toBe(1_200_000);
  });

  it('steps the due dates by the frequency from the start date', () => {
    const monthly = buildSchedule(input({ installmentsCount: 3, startDate: '2026-12-20' }));
    expect(
      monthly.rows.filter((row) => row.kind === 'installment').map((row) => row.dueDate)
    ).toEqual(['2027-01-20', '2027-02-20', '2027-03-20']);

    const quarterly = buildSchedule(
      input({ installmentsCount: 2, frequency: 'quarterly', startDate: '2026-12-20' })
    );
    expect(
      quarterly.rows.filter((row) => row.kind === 'installment').map((row) => row.dueDate)
    ).toEqual(['2027-03-20', '2027-06-20']);

    const yearly = buildSchedule(
      input({ installmentsCount: 2, frequency: 'yearly', startDate: '2026-12-20' })
    );
    expect(
      yearly.rows.filter((row) => row.kind === 'installment').map((row) => row.dueDate)
    ).toEqual(['2027-12-20', '2028-12-20']);
  });

  it('clamps a month-end start date the same way the database does', () => {
    const preview = buildSchedule(input({ installmentsCount: 2, startDate: '2027-01-31' }));
    expect(
      preview.rows.filter((row) => row.kind === 'installment').map((row) => row.dueDate)
    ).toEqual(['2027-02-28', '2027-03-31']);
  });

  it('returns no rows rather than a broken schedule when the input cannot be split', () => {
    expect(buildSchedule(input({ installmentsCount: 0 })).rows).toEqual([]);
    expect(buildSchedule(input({ totalMinor: 0 })).rows).toEqual([]);
  });
});

describe('vatMinor', () => {
  it('adds nothing at zero and rounds half up at 14%', () => {
    expect(vatMinor(100_000, 0)).toBe(0);
    expect(vatMinor(100_000, 1400)).toBe(14_000);
    // 25 piastres at 14% is 3.5, which the invoice trigger rounds to 4.
    expect(vatMinor(25, 1400)).toBe(4);
    expect(vatMinor(1001, 1400)).toBe(140);
  });

  it('adds the VAT to the row total', () => {
    expect(rowTotalMinor(100_000, 1400)).toBe(114_000);
    expect(rowTotalMinor(100_000, 0)).toBe(100_000);
  });
});

describe('summarisePlan', () => {
  const rows = [
    installment({ seq: 0, due_date: '2026-12-20', amount_minor: 250_000, invoice_id: 'inv-paid' }),
    installment({ seq: 1, due_date: '2027-01-20', amount_minor: 250_000, invoice_id: 'inv-sent' }),
    installment({
      seq: 2,
      due_date: '2026-12-01',
      amount_minor: 250_000,
      invoice_id: 'inv-overdue',
    }),
    installment({ seq: 3, due_date: '2027-06-20', amount_minor: 250_000 }),
  ];

  const invoices = [
    invoice({ id: 'inv-paid', status: 'paid', total_minor: 250_000 }),
    invoice({ id: 'inv-sent', status: 'sent', total_minor: 250_000 }),
    invoice({ id: 'inv-overdue', status: 'sent', total_minor: 250_000 }),
  ];

  it('reads paid, overdue, next due and remaining off the schedule', () => {
    const summary = summarisePlan(rows, invoices, 0, TODAY);
    expect(summary.installmentCount).toBe(3);
    expect(summary.paidMinor).toBe(250_000);
    expect(summary.paidCount).toBe(1);
    expect(summary.overdueMinor).toBe(250_000);
    expect(summary.overdueCount).toBe(1);
    expect(summary.remainingMinor).toBe(750_000);
    expect(summary.invoicedCount).toBe(3);
    expect(summary.uninvoicedDueCount).toBe(0);
    expect(summary.nextDue).toEqual({
      seq: 1,
      kind: 'installment',
      dueDate: '2027-01-20',
      totalMinor: 250_000,
      invoiceId: 'inv-sent',
    });
  });

  it('values a row that has no invoice yet at the installment plus the plan VAT', () => {
    const summary = summarisePlan(
      [installment({ seq: 1, due_date: '2026-12-01', amount_minor: 100_000 })],
      [],
      1400,
      TODAY
    );
    expect(summary.remainingMinor).toBe(114_000);
    expect(summary.overdueMinor).toBe(114_000);
    expect(summary.uninvoicedDueCount).toBe(1);
  });

  it('trusts the invoice total when the invoice says something else', () => {
    const summary = summarisePlan(
      [installment({ seq: 1, amount_minor: 100_000, invoice_id: 'inv-x' })],
      [invoice({ id: 'inv-x', total_minor: 114_000, status: 'sent' })],
      0,
      TODAY
    );
    expect(summary.remainingMinor).toBe(114_000);
  });

  it('counts a not-yet-due installment as neither overdue nor awaiting an invoice', () => {
    const summary = summarisePlan(
      [installment({ seq: 1, due_date: '2027-06-20', amount_minor: 100_000 })],
      [],
      0,
      TODAY
    );
    expect(summary.overdueCount).toBe(0);
    expect(summary.uninvoicedDueCount).toBe(0);
    expect(summary.remainingMinor).toBe(100_000);
  });
});
