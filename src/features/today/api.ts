/**
 * What today's screen reads.
 *
 * Every row here is assembled from records the app already keeps, and nothing is written: the
 * ranking is computed in the browser from a bounded set of candidates, so the screen needs no
 * new table, no new function and no migration. The bounds are the point — a brokerage with two
 * thousand open leads must not download two thousand of them to show five, so the candidates
 * are the ones whose follow-up date has arrived and the ones nothing has touched for longest.
 */
import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import { todayInCairo } from '../invoices/status';
import { cairoDateKey } from '../reminders/schedule';
import type { Lead } from '../leads/types';
import type { PipelineStage } from '../deals/types';
import type { CustomerDebtRow } from '../collections/api';
import type { WhatsAppTarget, WhatsAppTemplateKey } from '../whatsapp/types';
import {
  CONTACT_KINDS,
  cairoDaysSince,
  dealStillDays,
  leadReason,
  leadScore,
  type LeadFacts,
  type TodayReason,
} from './reasons';

const MS_PER_DAY = 86_400_000;
const CANDIDATE_LIMIT = 40;
const TODAY_ROWS = 5;
const CHASE_WINDOW_DAYS = 3;

interface ActivityRow {
  id: string;
  kind: string;
  lead_id: string | null;
  deal_id: string | null;
  contact_id: string | null;
  company_id: string | null;
  outcome: string | null;
  completed_at: string | null;
  created_at: string;
}

interface VisitRow {
  lead_id: string;
  status: string;
  scheduled_at: string;
  completed_at: string | null;
}

interface QuoteRow {
  deal_id: string | null;
  number: string;
  issue_date: string;
  total_minor: number;
}

interface DealRow {
  id: string;
  lead_id: string | null;
  title: string;
  stage_id: string;
  amount_minor: number;
  updated_at: string;
  contact_id: string | null;
  company_id: string | null;
}

interface InvoiceRow {
  id: string;
  number: string;
  deal_id: string | null;
  contact_id: string | null;
  company_id: string | null;
  buyer_name: string;
  due_date: string | null;
}

interface ContactRow {
  id: string;
  phone: string | null;
  whatsapp: string | null;
}

export interface TodayLeadRow {
  leadId: string;
  name: string;
  phone: string | null;
  ownerId: string | null;
  reason: TodayReason;
  score: number;
  wa: WhatsAppTarget;
  templateKey: WhatsAppTemplateKey;
}

export interface TodayDealRow {
  dealId: string;
  title: string;
  stageName: string;
  daysStill: number;
  amountMinor: number;
}

export interface TodayInvoiceRow {
  key: string;
  name: string;
  daysLate: number;
  invoiceCount: number;
  outstandingMinor: number;
  invoiceNumber: string | null;
  wa: WhatsAppTarget;
}

const ACTIVITY_COLUMNS =
  'id,kind,lead_id,deal_id,contact_id,company_id,outcome,completed_at,created_at';

/** The two reads that decide who could be on the list at all. */
export async function loadCandidateLeads(agentId: string | null): Promise<Lead[]> {
  function base() {
    let query = supabase.from('leads').select('*').in('status', ['new', 'contacted', 'qualified']);
    if (agentId) query = query.eq('owner_id', agentId);
    return query;
  }

  const [byFollowUp, byStaleness] = await Promise.all([
    base()
      .not('next_follow_up_at', 'is', null)
      .order('next_follow_up_at', { ascending: true })
      .limit(CANDIDATE_LIMIT),
    base().order('updated_at', { ascending: true }).limit(CANDIDATE_LIMIT),
  ]);
  if (byFollowUp.error) throw byFollowUp.error;
  if (byStaleness.error) throw byStaleness.error;

  const merged = new Map<string, Lead>();
  for (const lead of [...(byFollowUp.data ?? []), ...(byStaleness.data ?? [])]) {
    merged.set(lead.id, lead as Lead);
  }
  return [...merged.values()];
}

async function loadLeadActivities(leadIds: string[]): Promise<ActivityRow[]> {
  if (leadIds.length === 0) return [];
  const { data, error } = await supabase
    .from('activities')
    .select(ACTIVITY_COLUMNS)
    .in('lead_id', leadIds)
    .in('kind', CONTACT_KINDS as unknown as string[])
    .not('completed_at', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(600);
  if (error) throw error;
  return (data ?? []) as ActivityRow[];
}

async function loadLeadVisits(leadIds: string[]): Promise<VisitRow[]> {
  if (leadIds.length === 0) return [];
  const { data, error } = await supabase
    .from('unit_visits')
    .select('lead_id,status,scheduled_at,completed_at')
    .in('lead_id', leadIds)
    .order('scheduled_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []) as VisitRow[];
}

async function loadLeadDeals(leadIds: string[]): Promise<DealRow[]> {
  if (leadIds.length === 0) return [];
  const { data, error } = await supabase
    .from('deals')
    .select('id,lead_id,title,stage_id,amount_minor,updated_at,contact_id,company_id')
    .in('lead_id', leadIds)
    .limit(200);
  if (error) throw error;
  return (data ?? []) as DealRow[];
}

async function loadSentQuotes(dealIds: string[]): Promise<QuoteRow[]> {
  if (dealIds.length === 0) return [];
  const { data, error } = await supabase
    .from('quotations')
    .select('deal_id,number,issue_date,total_minor')
    .in('deal_id', dealIds)
    .eq('status', 'sent')
    .order('issue_date', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as QuoteRow[];
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string | null): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    if (!id) continue;
    const list = map.get(id);
    if (list) list.push(row);
    else map.set(id, [row]);
  }
  return map;
}

/**
 * The five clients to call, in order, each with the reason that put them there.
 *
 * A lead with no reason in its records is dropped rather than shown with a blank line, and the
 * count the screen shows is the number of leads that earned a row, not the number of leads.
 */
export async function loadTodayLeads(
  agentId: string | null,
  now: Date
): Promise<{ rows: TodayLeadRow[]; dueCount: number }> {
  const leads = await loadCandidateLeads(agentId);
  if (leads.length === 0) return { rows: [], dueCount: 0 };

  const leadIds = leads.map((lead) => lead.id);
  const [activities, visits, deals] = await Promise.all([
    loadLeadActivities(leadIds),
    loadLeadVisits(leadIds),
    loadLeadDeals(leadIds),
  ]);
  const quotes = await loadSentQuotes(deals.map((deal) => deal.id));

  const activitiesByLead = groupBy(activities, (row) => row.lead_id);
  const visitsByLead = groupBy(visits, (row) => row.lead_id);
  const dealsByLead = groupBy(deals, (row) => row.lead_id);
  const quoteByDeal = new Map<string, QuoteRow>();
  for (const quote of quotes) {
    if (quote.deal_id && !quoteByDeal.has(quote.deal_id)) quoteByDeal.set(quote.deal_id, quote);
  }

  const ranked: TodayLeadRow[] = [];

  for (const lead of leads) {
    const touches = activitiesByLead.get(lead.id) ?? [];
    const leadVisits = (visitsByLead.get(lead.id) ?? []).filter(
      (visit) => visit.status === 'completed' || visit.completed_at !== null
    );
    const newestQuote = (dealsByLead.get(lead.id) ?? [])
      .map((deal) => quoteByDeal.get(deal.id))
      .filter((quote): quote is QuoteRow => Boolean(quote))
      .sort((a, b) => b.issue_date.localeCompare(a.issue_date))[0];

    const facts: LeadFacts = {
      id: lead.id,
      name: lead.name,
      phone: lead.phone,
      whatsapp: lead.whatsapp,
      priority: lead.priority,
      status: lead.status,
      createdAt: lead.created_at,
      nextFollowUpAt: lead.next_follow_up_at,
      lastContactAt: touches[0]?.completed_at ?? null,
      recentOutcomes: touches
        .map((touch) => touch.outcome)
        .filter((outcome): outcome is string => Boolean(outcome)),
      contactCount: touches.length,
      completedVisits: leadVisits.length,
      lastVisitAt: leadVisits[0]?.completed_at ?? leadVisits[0]?.scheduled_at ?? null,
      quote: newestQuote
        ? {
            number: newestQuote.number,
            issuedAt: `${newestQuote.issue_date}T00:00:00`,
            totalMinor: newestQuote.total_minor,
          }
        : null,
    };

    const reason = leadReason(facts, now);
    if (!reason) continue;

    ranked.push({
      leadId: lead.id,
      name: lead.name,
      phone: lead.phone,
      ownerId: lead.owner_id,
      reason,
      score: leadScore(reason, facts),
      templateKey: reason.kind === 'quote_silent' ? 'afterQuote' : 'firstContact',
      wa: {
        kind: 'lead',
        recordId: lead.id,
        recordName: lead.name,
        customerName: lead.name,
        // The quote's own figure when one is out: the message names what he was quoted.
        amountMinor: facts.quote?.totalMinor ?? lead.amount_minor,
        invoiceNumber: null,
        dueDate: null,
        paid: false,
        phones: [lead.whatsapp, lead.phone],
        leadId: lead.id,
        dealId: null,
        contactId: null,
        companyId: null,
      },
    });
  }

  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'ar'));
  return { rows: ranked.slice(0, TODAY_ROWS), dueCount: ranked.length };
}

/** Touches on any record in the last few days, so a row that was just handled leaves. */
export async function loadRecentTouches(now: Date): Promise<ActivityRow[]> {
  const since = new Date(now.getTime() - CHASE_WINDOW_DAYS * MS_PER_DAY).toISOString();
  const { data, error } = await supabase
    .from('activities')
    .select(ACTIVITY_COLUMNS)
    .in('kind', CONTACT_KINDS as unknown as string[])
    .not('completed_at', 'is', null)
    .gte('completed_at', since)
    .order('completed_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []) as ActivityRow[];
}

/**
 * Deals nothing has moved for a week.
 *
 * `updated_at` is the last time anyone edited the deal, and the last touch on it is the last
 * time anyone spoke to the customer about it; the deal is still when the later of the two is
 * older than the week. A deal touched today is not stalled today, however old the edit is.
 */
export async function loadStalledDeals(
  agentId: string | null,
  stages: readonly PipelineStage[],
  now: Date
): Promise<TodayDealRow[]> {
  const openStages = stages.filter((stage) => !stage.is_won && !stage.is_lost);
  if (openStages.length === 0) return [];

  let query = supabase
    .from('deals')
    .select('id,lead_id,title,stage_id,amount_minor,updated_at,contact_id,company_id')
    .in(
      'stage_id',
      openStages.map((stage) => stage.id)
    )
    .order('updated_at', { ascending: true })
    .limit(60);
  if (agentId) query = query.eq('owner_id', agentId);

  const [dealsResult, touches] = await Promise.all([query, loadRecentTouches(now)]);
  if (dealsResult.error) throw dealsResult.error;

  const lastTouchByDeal = new Map<string, string>();
  for (const touch of touches) {
    if (!touch.deal_id || !touch.completed_at) continue;
    if (!lastTouchByDeal.has(touch.deal_id)) lastTouchByDeal.set(touch.deal_id, touch.completed_at);
  }
  const todayKey = cairoDateKey(now);
  const stageNames = new Map(stages.map((stage) => [stage.id, stage.name]));

  const rows: TodayDealRow[] = [];
  for (const deal of (dealsResult.data ?? []) as DealRow[]) {
    const lastTouch = lastTouchByDeal.get(deal.id) ?? null;
    if (lastTouch && cairoDateKey(new Date(lastTouch)) === todayKey) continue;
    const daysStill = dealStillDays(deal.updated_at, lastTouch, now);
    if (daysStill <= 7) continue;
    rows.push({
      dealId: deal.id,
      title: deal.title,
      stageName: stageNames.get(deal.stage_id) ?? '',
      daysStill,
      amountMinor: deal.amount_minor,
    });
  }

  rows.sort((a, b) => b.daysStill - a.daysStill);
  return rows.slice(0, TODAY_ROWS);
}

/**
 * Customers whose money is late.
 *
 * What is owed comes from `collections_customers`, which is the one place in the app that
 * works out a balance from invoices minus receipts; this screen must not work it out a second
 * way. The invoice number is read back from the invoice the collection row points at, because
 * the message a broker sends names it.
 */
export async function loadOverdueInvoices(now: Date): Promise<TodayInvoiceRow[]> {
  const [customers, touches] = await Promise.all([
    callRpc<CustomerDebtRow[]>('collections_customers', {
      p_today: todayInCairo(now),
      p_limit: 20,
      p_offset: 0,
      p_search: null,
      p_sort: 'days',
      p_dir: 'desc',
    }),
    loadRecentTouches(now),
  ]);

  const late = (customers ?? []).filter((row) => Number(row.max_days_late) > 0);
  if (late.length === 0) return [];

  const invoiceIds = late.map((row) => row.chase_invoice_id);
  const contactIds = late.map((row) => row.contact_id).filter((id): id is string => Boolean(id));

  const [invoicesResult, contactsResult] = await Promise.all([
    supabase
      .from('invoices')
      .select('id,number,deal_id,contact_id,company_id,buyer_name,due_date')
      .in('id', invoiceIds),
    contactIds.length > 0
      ? supabase.from('contacts').select('id,phone,whatsapp').in('id', contactIds)
      : Promise.resolve({ data: [] as ContactRow[], error: null }),
  ]);
  if (invoicesResult.error) throw invoicesResult.error;
  if (contactsResult.error) throw contactsResult.error;

  const invoiceById = new Map(
    ((invoicesResult.data ?? []) as InvoiceRow[]).map((invoice) => [invoice.id, invoice])
  );
  const contactById = new Map(
    ((contactsResult.data ?? []) as ContactRow[]).map((contact) => [contact.id, contact])
  );

  const chasedRecently = new Set<string>();
  for (const touch of touches) {
    if (touch.contact_id) chasedRecently.add(`contact:${touch.contact_id}`);
    if (touch.company_id) chasedRecently.add(`company:${touch.company_id}`);
    if (touch.deal_id) chasedRecently.add(`deal:${touch.deal_id}`);
  }

  const rows: TodayInvoiceRow[] = [];
  for (const customer of late) {
    const invoice = invoiceById.get(customer.chase_invoice_id);
    const contact = customer.contact_id ? contactById.get(customer.contact_id) : undefined;
    const alreadyChased =
      (customer.contact_id && chasedRecently.has(`contact:${customer.contact_id}`)) ||
      (customer.company_id && chasedRecently.has(`company:${customer.company_id}`)) ||
      (invoice?.deal_id && chasedRecently.has(`deal:${invoice.deal_id}`));
    if (alreadyChased) continue;

    const name = customer.name.trim() || invoice?.buyer_name || '';
    rows.push({
      key: customer.customer_key,
      name,
      daysLate: Number(customer.max_days_late),
      invoiceCount: Number(customer.invoice_count),
      outstandingMinor: Number(customer.outstanding_minor),
      invoiceNumber: invoice?.number ?? null,
      wa: {
        kind: 'invoice',
        recordId: customer.chase_invoice_id,
        recordName: invoice?.number ?? name,
        customerName: name,
        amountMinor: Number(customer.outstanding_minor),
        invoiceNumber: invoice?.number ?? null,
        dueDate: customer.oldest_due_date,
        paid: false,
        phones: [contact?.whatsapp, contact?.phone],
        leadId: null,
        dealId: invoice?.deal_id ?? null,
        contactId: customer.contact_id,
        companyId: customer.company_id,
      },
    });
  }

  rows.sort((a, b) => b.daysLate - a.daysLate);
  return rows.slice(0, TODAY_ROWS);
}

/** Exposed for the screen's day line, so "today" is one value everywhere. */
export function todayKey(now: Date): string {
  return cairoDateKey(now);
}

/** Days between two ISO instants on the Cairo calendar; used by the screen's copy. */
export function daysSince(iso: string, now: Date): number {
  return cairoDaysSince(iso, now);
}
