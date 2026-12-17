import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type { Activity } from '../activities/types';
import type { Invoice } from '../invoices/types';
import type { AgingBucket } from './aging';
import { paymentReminderSubject } from './messages';

export type ReminderChannel = 'whatsapp' | 'copy';

export interface PaymentReminderLog {
  invoice: Invoice;
  message: string;
  channel: ReminderChannel;
}

/**
 * Record a chase on the customer's history.
 *
 * It is an `activities` row like every other touch: kind `whatsapp` when the message went out
 * through WhatsApp, `note` when it was copied and sent by hand, completed at once because the
 * chase has happened. The invoice links the row to the same contact, company and deal the
 * invoice is on, and the invoice number goes in the subject so the history reads true.
 */
export async function logPaymentReminder({
  invoice,
  message,
  channel,
}: PaymentReminderLog): Promise<Activity> {
  const { data, error } = await supabase
    .from('activities')
    .insert({
      kind: channel === 'whatsapp' ? 'whatsapp' : 'note',
      subject: paymentReminderSubject(invoice.number),
      description: message,
      completed_at: new Date().toISOString(),
      contact_id: invoice.contact_id,
      company_id: invoice.company_id,
      deal_id: invoice.deal_id,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export interface CollectionsBucketTotal {
  bucket: AgingBucket;
  count: number;
  amountMinor: number;
}

export interface CollectionsTotals {
  outstandingMinor: number;
  overdueMinor: number;
  owedCount: number;
  collectedMinor: number;
  paidCount: number;
  draftCount: number;
  customerCount: number;
  buckets: CollectionsBucketTotal[];
}

/**
 * The tiles and the ageing bars, added up by the database.
 *
 * These used to be computed in the browser from a capped list of invoices, which reads a
 * wrong outstanding figure the moment a tenant has more invoices than the cap. A sum cannot
 * be asked for over REST on this project, so it comes from `collections_totals`.
 */
export async function collectionsTotals(today: string): Promise<CollectionsTotals> {
  const raw = await callRpc<{
    outstandingMinor: number;
    overdueMinor: number;
    owedCount: number;
    collectedMinor: number;
    paidCount: number;
    draftCount: number;
    customerCount: number;
    buckets: Array<{ bucket: AgingBucket; count: number; amountMinor: number }>;
  }>('collections_totals', { p_today: today });

  return {
    outstandingMinor: Number(raw.outstandingMinor ?? 0),
    overdueMinor: Number(raw.overdueMinor ?? 0),
    owedCount: Number(raw.owedCount ?? 0),
    collectedMinor: Number(raw.collectedMinor ?? 0),
    paidCount: Number(raw.paidCount ?? 0),
    draftCount: Number(raw.draftCount ?? 0),
    customerCount: Number(raw.customerCount ?? 0),
    buckets: (raw.buckets ?? []).map((entry) => ({
      bucket: entry.bucket,
      count: Number(entry.count ?? 0),
      amountMinor: Number(entry.amountMinor ?? 0),
    })),
  };
}

export const CUSTOMER_SORTS = ['overdue', 'outstanding', 'count', 'days', 'name'] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export interface CustomerDebtRow {
  customer_key: string;
  name: string;
  contact_id: string | null;
  company_id: string | null;
  outstanding_minor: number;
  overdue_minor: number;
  invoice_count: number;
  oldest_due_date: string | null;
  max_days_late: number;
  chase_invoice_id: string;
  total_count: number;
}

export interface CustomerListParams {
  today: string;
  page: number;
  pageSize: number;
  search: string;
  sort: CustomerSort;
  dir: SortDir;
}

/**
 * One page of customers who owe money, grouped and counted by the database
 * (`collections_customers`). `total_count` is the number of such customers for the whole
 * filter, not the number on this page.
 */
export async function collectionsCustomers(
  params: CustomerListParams
): Promise<Page<CustomerDebtRow>> {
  const { from } = rangeFor(params.page, params.pageSize);
  const rows = await callRpc<CustomerDebtRow[]>('collections_customers', {
    p_today: params.today,
    p_limit: params.pageSize,
    p_offset: from,
    p_search: params.search.trim() || null,
    p_sort: params.sort,
    p_dir: params.dir,
  });
  const normalised = rows.map((row) => ({
    ...row,
    outstanding_minor: Number(row.outstanding_minor ?? 0),
    overdue_minor: Number(row.overdue_minor ?? 0),
    invoice_count: Number(row.invoice_count ?? 0),
    max_days_late: Number(row.max_days_late ?? 0),
    total_count: Number(row.total_count ?? 0),
  }));
  return { rows: normalised, total: normalised[0]?.total_count ?? 0 };
}

export const OWED_SORTS = ['due_date', 'total_minor', 'buyer_name', 'number'] as const;
export type OwedSort = (typeof OWED_SORTS)[number];

export interface OwedListParams {
  page: number;
  pageSize: number;
  sort: OwedSort;
  dir: SortDir;
  search: string;
}

/** One page of the invoices that are still owed (status `sent`), newest due date first. */
export async function listOwedInvoicesPage(params: OwedListParams): Promise<Page<Invoice>> {
  let query = supabase.from('invoices').select('*', { count: 'exact' }).eq('status', 'sent');
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['buyer_name', 'number'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}
