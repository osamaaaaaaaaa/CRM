/**
 * Collections arithmetic: who owes what, and how late.
 *
 * Everything here is derived from the same `invoices` rows the invoices list reads, with the
 * same Cairo date helpers in `../invoices/status`. There is no stored outstanding figure and
 * no second source of truth, so an invoice cannot count twice or fall out of both views.
 * Drafts are not owed yet and are counted separately; paid invoices are the collected total.
 */
import { displayStatus, todayInCairo } from '../invoices/status';
import type { Invoice, InvoiceDisplayStatus } from '../invoices/types';

export type AgingBucket = 'not_due' | 'late_1_30' | 'late_31_60' | 'late_60_plus';

export const AGING_BUCKETS: readonly AgingBucket[] = [
  'not_due',
  'late_1_30',
  'late_31_60',
  'late_60_plus',
];

const MS_PER_DAY = 86_400_000;

/**
 * Whole days from one Cairo calendar day to another, both `yyyy-mm-dd` as the database stores
 * a date column. Parsed as UTC midnight so a DST switch cannot turn a day into 23 hours.
 */
export function daysBetweenKeys(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.round((end - start) / MS_PER_DAY);
}

/** Days past the due date for a sent invoice; zero when it is not due yet or has no due date. */
export function daysLate(
  invoice: Pick<Invoice, 'status' | 'due_date'>,
  today: string = todayInCairo()
): number {
  if (invoice.status !== 'sent' || !invoice.due_date) return 0;
  const late = daysBetweenKeys(invoice.due_date, today);
  return late > 0 ? late : 0;
}

export function agingBucket(
  invoice: Pick<Invoice, 'status' | 'due_date'>,
  today: string = todayInCairo()
): AgingBucket {
  const late = daysLate(invoice, today);
  if (late === 0) return 'not_due';
  if (late <= 30) return 'late_1_30';
  if (late <= 60) return 'late_31_60';
  return 'late_60_plus';
}

export interface CollectionsRow {
  invoice: Invoice;
  status: InvoiceDisplayStatus;
  bucket: AgingBucket;
  daysLate: number;
}

export interface BucketTotal {
  bucket: AgingBucket;
  count: number;
  amountMinor: number;
}

export interface CustomerDebt {
  key: string;
  name: string;
  contactId: string | null;
  companyId: string | null;
  outstandingMinor: number;
  overdueMinor: number;
  invoiceCount: number;
  oldestDueDate: string | null;
  maxDaysLate: number;
  /** The invoice to chase: the most overdue one, then the one due first. */
  chaseInvoiceId: string;
}

export interface CollectionsView {
  /** One row per invoice that is owed or collected; drafts are left out. */
  rows: CollectionsRow[];
  buckets: BucketTotal[];
  customers: CustomerDebt[];
  outstandingMinor: number;
  overdueMinor: number;
  collectedMinor: number;
  /** Ids of the paid invoices behind `collectedMinor`, so the reconciliation can see them. */
  collectedIds: string[];
  draftCount: number;
  paidCount: number;
}

/** Buyer names that differ only in spacing or case are the same customer. */
export function customerKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function isBetterChase(candidate: CollectionsRow, current: CollectionsRow | null): boolean {
  if (!current) return true;
  if (candidate.daysLate !== current.daysLate) return candidate.daysLate > current.daysLate;
  const candidateDue = candidate.invoice.due_date ?? '9999-12-31';
  const currentDue = current.invoice.due_date ?? '9999-12-31';
  return candidateDue < currentDue;
}

export function buildCollectionsView(
  invoices: readonly Invoice[],
  today: string = todayInCairo()
): CollectionsView {
  const rows: CollectionsRow[] = [];
  let collectedMinor = 0;
  const collectedIds: string[] = [];
  let draftCount = 0;

  for (const invoice of invoices) {
    if (invoice.status === 'draft') {
      draftCount += 1;
      continue;
    }
    if (invoice.status === 'paid') {
      collectedMinor += invoice.total_minor;
      collectedIds.push(invoice.id);
      continue;
    }
    rows.push({
      invoice,
      status: displayStatus(invoice, today),
      bucket: agingBucket(invoice, today),
      daysLate: daysLate(invoice, today),
    });
  }

  const bucketTotals = new Map<AgingBucket, BucketTotal>(
    AGING_BUCKETS.map((bucket) => [bucket, { bucket, count: 0, amountMinor: 0 }])
  );
  const customerTotals = new Map<string, CustomerDebt & { chase: CollectionsRow | null }>();
  let outstandingMinor = 0;
  let overdueMinor = 0;

  for (const row of rows) {
    const bucketTotal = bucketTotals.get(row.bucket);
    if (bucketTotal) {
      bucketTotal.count += 1;
      bucketTotal.amountMinor += row.invoice.total_minor;
    }

    outstandingMinor += row.invoice.total_minor;
    if (row.bucket !== 'not_due') overdueMinor += row.invoice.total_minor;

    const key = customerKey(row.invoice.buyer_name);
    const existing = customerTotals.get(key);
    if (!existing) {
      customerTotals.set(key, {
        key,
        name: row.invoice.buyer_name.trim(),
        contactId: row.invoice.contact_id,
        companyId: row.invoice.company_id,
        outstandingMinor: row.invoice.total_minor,
        overdueMinor: row.bucket === 'not_due' ? 0 : row.invoice.total_minor,
        invoiceCount: 1,
        oldestDueDate: row.invoice.due_date,
        maxDaysLate: row.daysLate,
        chaseInvoiceId: row.invoice.id,
        chase: row,
      });
      continue;
    }

    existing.outstandingMinor += row.invoice.total_minor;
    if (row.bucket !== 'not_due') existing.overdueMinor += row.invoice.total_minor;
    existing.invoiceCount += 1;
    existing.contactId = existing.contactId ?? row.invoice.contact_id;
    existing.companyId = existing.companyId ?? row.invoice.company_id;
    existing.maxDaysLate = Math.max(existing.maxDaysLate, row.daysLate);
    if (
      row.invoice.due_date &&
      (!existing.oldestDueDate || row.invoice.due_date < existing.oldestDueDate)
    ) {
      existing.oldestDueDate = row.invoice.due_date;
    }
    if (isBetterChase(row, existing.chase)) {
      existing.chase = row;
      existing.chaseInvoiceId = row.invoice.id;
    }
  }

  const customers = [...customerTotals.values()]
    .map((entry) => ({
      key: entry.key,
      name: entry.name,
      contactId: entry.contactId,
      companyId: entry.companyId,
      outstandingMinor: entry.outstandingMinor,
      overdueMinor: entry.overdueMinor,
      invoiceCount: entry.invoiceCount,
      oldestDueDate: entry.oldestDueDate,
      maxDaysLate: entry.maxDaysLate,
      chaseInvoiceId: entry.chaseInvoiceId,
    }))
    .sort(
      (a, b) => b.outstandingMinor - a.outstandingMinor || a.name.localeCompare(b.name, 'ar') || 0
    );

  return {
    rows,
    buckets: AGING_BUCKETS.map(
      (bucket) => bucketTotals.get(bucket) ?? { bucket, count: 0, amountMinor: 0 }
    ),
    customers,
    outstandingMinor,
    overdueMinor,
    collectedMinor,
    collectedIds,
    draftCount,
    paidCount: collectedIds.length,
  };
}

export interface Reconciliation {
  ok: boolean;
  /** Every invoice the tenant can see, drafts included. */
  invoiceCount: number;
  draftCount: number;
  /** Invoices that are owed or collected, i.e. what both screens must agree on. */
  countedCount: number;
  expectedMinor: number;
  countedMinor: number;
  duplicateIds: string[];
  missingIds: string[];
  unexpectedIds: string[];
}

/**
 * The check the two screens must pass together: every non-draft invoice appears exactly once in
 * the collections view (as owed or as collected), nothing appears that the invoices list does
 * not have, the bucket totals add up to the outstanding total, and outstanding + collected
 * equals the sum of the same invoices the invoices list shows.
 */
export function reconcileCollections(
  invoices: readonly Invoice[],
  view: CollectionsView
): Reconciliation {
  const expected = invoices.filter((invoice) => invoice.status !== 'draft');
  const expectedIds = new Set(expected.map((invoice) => invoice.id));
  const expectedMinor = expected.reduce((sum, invoice) => sum + invoice.total_minor, 0);
  const countedMinor = view.outstandingMinor + view.collectedMinor;

  const seen = new Map<string, number>();
  const count = (id: string) => seen.set(id, (seen.get(id) ?? 0) + 1);
  for (const row of view.rows) count(row.invoice.id);
  for (const id of view.collectedIds) count(id);

  const duplicateIds = [...seen.entries()].filter(([, times]) => times > 1).map(([id]) => id);
  const missingIds = expected
    .filter((invoice) => !seen.has(invoice.id))
    .map((invoice) => invoice.id);
  const unexpectedIds = [...seen.keys()].filter((id) => !expectedIds.has(id));

  const bucketCount = view.buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const bucketMinor = view.buckets.reduce((sum, bucket) => sum + bucket.amountMinor, 0);

  const ok =
    duplicateIds.length === 0 &&
    missingIds.length === 0 &&
    unexpectedIds.length === 0 &&
    countedMinor === expectedMinor &&
    bucketCount === view.rows.length &&
    bucketMinor === view.outstandingMinor;

  return {
    ok,
    invoiceCount: invoices.length,
    draftCount: view.draftCount,
    countedCount: view.rows.length + view.collectedIds.length,
    expectedMinor,
    countedMinor,
    duplicateIds,
    missingIds,
    unexpectedIds,
  };
}
