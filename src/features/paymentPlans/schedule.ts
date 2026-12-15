/**
 * The installment schedule, computed twice from the same rules.
 *
 * `private.build_installment_schedule()` in
 * `supabase/migrations/20261216003000_payment_plans.sql` writes the rows that are saved;
 * everything here mirrors it so the screen can show the table before anything is written.
 * The two have to agree to the piastre and to the day, so the tests below pin the rounding, the
 * month-end clamp and the sums, and the migration states the same rules in prose.
 *
 *   remaining        = total - down payment
 *   base             = remaining / count                      (whole piastres, rounded down)
 *   installment i<N  = base
 *   installment N    = remaining - base * (count - 1)
 */
import type { Invoice } from '../invoices/types';
import { todayInCairo } from '../invoices/status';
import type { Installment, InstallmentKind, PaymentPlanInput, PlanFrequency } from './types';

export const FREQUENCIES: readonly PlanFrequency[] = ['monthly', 'quarterly', 'yearly'];

export const MAX_INSTALLMENTS = 600;

export function frequencyMonths(frequency: PlanFrequency): number {
  switch (frequency) {
    case 'monthly':
      return 1;
    case 'quarterly':
      return 3;
    case 'yearly':
      return 12;
  }
}

/**
 * A `yyyy-mm-dd` date shifted by whole months, clamped to the last day of the target month:
 * 31 January plus a month is 28 February, never 3 March. Postgres' `make_interval(months => n)`
 * clamps the same way, so the preview and the saved row are the same day.
 */
export function addMonthsKey(dateKey: string, months: number): string {
  const parts = dateKey.split('-').map(Number);
  const [year, month, day] = parts;
  if (!year || !month || !day) return dateKey;

  const monthIndex = month - 1 + months;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDay);

  return [
    targetYear.toString().padStart(4, '0'),
    (targetMonth + 1).toString().padStart(2, '0'),
    targetDay.toString().padStart(2, '0'),
  ].join('-');
}

export interface ScheduleRow {
  /** 0 is the down payment; 1..n are the installments the customer counts. */
  seq: number;
  kind: InstallmentKind;
  dueDate: string;
  amountMinor: number;
}

export interface SchedulePreview {
  rows: ScheduleRow[];
  /** What the rows add up to before VAT; equal to the contract total when the split is valid. */
  netTotalMinor: number;
}

/** The rows the database will write for this input, in the order it writes them. */
export function buildSchedule(input: PaymentPlanInput): SchedulePreview {
  const { totalMinor, downPaymentMinor, installmentsCount, frequency, startDate } = input;
  const rows: ScheduleRow[] = [];

  if (installmentsCount < 1 || totalMinor <= 0) {
    return { rows, netTotalMinor: 0 };
  }

  const remaining = totalMinor - downPaymentMinor;
  const base = Math.floor(remaining / installmentsCount);
  const months = frequencyMonths(frequency);

  if (downPaymentMinor > 0) {
    rows.push({ seq: 0, kind: 'down_payment', dueDate: startDate, amountMinor: downPaymentMinor });
  }

  for (let index = 1; index <= installmentsCount; index += 1) {
    const amount = index === installmentsCount ? remaining - base * (installmentsCount - 1) : base;
    rows.push({
      seq: index,
      kind: 'installment',
      dueDate: addMonthsKey(startDate, index * months),
      amountMinor: amount,
    });
  }

  return {
    rows,
    netTotalMinor: rows.reduce((sum, row) => sum + row.amountMinor, 0),
  };
}

/**
 * VAT on one installment, rounded half up to the piastre. The invoice trigger computes
 * `(base * rate + 5000) / 10000` in integer division, which is this function for every
 * non-negative amount.
 */
export function vatMinor(amountMinor: number, vatRateBp: number): number {
  if (vatRateBp <= 0) return 0;
  return Math.floor((amountMinor * vatRateBp + 5000) / 10000);
}

/** What the customer owes for this row: the installment plus its VAT. */
export function rowTotalMinor(amountMinor: number, vatRateBp: number): number {
  return amountMinor + vatMinor(amountMinor, vatRateBp);
}

export interface PlanNextDue {
  seq: number;
  kind: InstallmentKind;
  dueDate: string;
  totalMinor: number;
  invoiceId: string | null;
}

export interface PlanSummary {
  /** Installments only: the down payment is not one of the count the customer agreed to. */
  installmentCount: number;
  paidMinor: number;
  paidCount: number;
  overdueMinor: number;
  overdueCount: number;
  remainingMinor: number;
  invoicedCount: number;
  /** Installments that are due today or earlier and have no invoice yet. */
  uninvoicedDueCount: number;
  nextDue: PlanNextDue | null;
}

/**
 * What is paid, what is due next, what is overdue and what is left, read off the schedule and
 * the invoices it generated. An issued invoice's own total is the authority for its row, because
 * the invoice is what the customer was billed; a row with no invoice yet is valued at the
 * installment plus the plan's VAT.
 */
export function summarisePlan(
  installments: readonly Installment[],
  invoices: readonly Invoice[],
  vatRateBp: number,
  today: string = todayInCairo()
): PlanSummary {
  const invoiceById = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  const sorted = [...installments].sort((a, b) => a.seq - b.seq);

  let paidMinor = 0;
  let paidCount = 0;
  let overdueMinor = 0;
  let overdueCount = 0;
  let remainingMinor = 0;
  let invoicedCount = 0;
  let uninvoicedDueCount = 0;
  let nextDue: PlanNextDue | null = null;

  for (const row of sorted) {
    const invoice = row.invoice_id ? invoiceById.get(row.invoice_id) : undefined;
    const totalMinor = invoice ? invoice.total_minor : rowTotalMinor(row.amount_minor, vatRateBp);

    if (invoice) invoicedCount += 1;

    if (invoice?.status === 'paid') {
      paidMinor += totalMinor;
      paidCount += 1;
      continue;
    }

    remainingMinor += totalMinor;

    if (row.due_date < today) {
      overdueMinor += totalMinor;
      overdueCount += 1;
    }

    if (!invoice && row.due_date <= today) uninvoicedDueCount += 1;

    if (!nextDue) {
      nextDue = {
        seq: row.seq,
        // The column is plain text in the generated types; the schedule only writes these two.
        kind: row.kind === 'down_payment' ? 'down_payment' : 'installment',
        dueDate: row.due_date,
        totalMinor,
        invoiceId: row.invoice_id,
      };
    }
  }

  return {
    installmentCount: sorted.filter((row) => row.kind === 'installment').length,
    paidMinor,
    paidCount,
    overdueMinor,
    overdueCount,
    remainingMinor,
    invoicedCount,
    uninvoicedDueCount,
    nextDue,
  };
}
