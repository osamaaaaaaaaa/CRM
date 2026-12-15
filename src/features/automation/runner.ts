import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { createActivity } from '../activities/api';
import { ensureAndListStages, listDeals } from '../deals/api';
import { isOverdue, todayInCairo } from '../invoices/status';
import { listInvoices } from '../invoices/api';
import { listLeads } from '../leads/api';
import { cairoDayAt } from '../reminders/schedule';
import { listMembers } from '../team/api';
import {
  assignRecordOwner,
  claimRun,
  finishRun,
  listRules,
  listRunKeys,
  moveDealStage,
} from './api';
import { planRuns } from './plan';
import { describeAction, type RuleContext } from './rules';
import type { AutomationCandidate, AutomationPassResult, PlannedRun, RuleAction } from './types';

/**
 * The whole execution model, in one place and honestly named: a pass runs in the browser
 * when the app opens and again after the record that triggers a rule changes. There is no
 * server cron on this project, so nothing fires while the app is closed.
 *
 * A pass never acts twice on the same event: the run row is claimed first, and its unique
 * key makes a repeat claim a no-op. The action then writes through the tables the app
 * already owns (activities, deals.owner_id/stage_id, leads.owner_id, invoices.owner_id).
 */

const DAY_MS = 86_400_000;

function daysBetween(later: string, earlier: string): number {
  const a = Date.parse(`${later}T00:00:00Z`);
  const b = Date.parse(`${earlier}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((a - b) / DAY_MS);
}

function daysLate(dueDate: string | null, today: string): number | null {
  if (!dueDate) return null;
  const late = daysBetween(today, dueDate);
  return late > 0 ? late : null;
}

function dealCandidates(deals: Awaited<ReturnType<typeof listDeals>>): AutomationCandidate[] {
  return deals.map((deal) => ({
    recordType: 'deal',
    recordId: deal.id,
    label: deal.title,
    amountMinor: deal.amount_minor,
    source: null,
    daysLate: null,
    stageId: deal.stage_id,
    createdAt: deal.created_at,
    ownerId: deal.owner_id,
    links: {
      leadId: deal.lead_id,
      dealId: deal.id,
      contactId: deal.contact_id,
      companyId: deal.company_id,
    },
  }));
}

function leadCandidates(leads: Awaited<ReturnType<typeof listLeads>>): AutomationCandidate[] {
  return leads.map((lead) => ({
    recordType: 'lead',
    recordId: lead.id,
    label: lead.name,
    amountMinor: lead.amount_minor,
    source: lead.source,
    daysLate: null,
    stageId: null,
    createdAt: lead.created_at,
    ownerId: lead.owner_id,
    links: { leadId: lead.id, dealId: null, contactId: null, companyId: null },
  }));
}

function invoiceCandidates(
  invoices: Awaited<ReturnType<typeof listInvoices>>,
  today: string
): AutomationCandidate[] {
  return invoices
    .filter((invoice) => isOverdue(invoice, today))
    .map((invoice) => ({
      recordType: 'invoice',
      recordId: invoice.id,
      label: invoice.number,
      amountMinor: invoice.total_minor,
      source: null,
      daysLate: daysLate(invoice.due_date, today),
      stageId: null,
      createdAt: invoice.created_at,
      ownerId: invoice.owner_id,
      links: {
        leadId: null,
        dealId: invoice.deal_id,
        contactId: invoice.contact_id,
        companyId: invoice.company_id,
      },
    }));
}

interface ActionOutcome {
  phrase: string;
  error: string | null;
}

async function executeAction(
  run: PlannedRun,
  action: RuleAction,
  now: Date,
  context: RuleContext
): Promise<ActionOutcome> {
  const phrase = describeAction(action, context);
  const { candidate } = run;

  try {
    switch (action.kind) {
      case 'create_reminder': {
        const due = cairoDayAt(now, action.dueInDays, 9);
        await createActivity({
          kind: 'task',
          subject: fillTemplate(ar.automation.reminderSubject, {
            record: candidate.label,
          }).slice(0, 200),
          description: fillTemplate(ar.automation.reminderBody, { rule: run.rule.name }),
          due_at: due.toISOString(),
          priority: 'medium',
          lead_id: candidate.links.leadId,
          deal_id: candidate.links.dealId,
          contact_id: candidate.links.contactId,
          company_id: candidate.links.companyId,
          assigned_to: candidate.ownerId,
        });
        return { phrase, error: null };
      }
      case 'assign_owner': {
        await assignRecordOwner(candidate.recordType, candidate.recordId, action.userId);
        return { phrase, error: null };
      }
      case 'move_stage': {
        if (candidate.recordType !== 'deal') return { phrase, error: null };
        await moveDealStage(candidate.recordId, action.stageId);
        return { phrase, error: null };
      }
    }
  } catch (error) {
    return {
      phrase,
      error: error instanceof Error ? error.message : ar.automation.actionFailed,
    };
  }
}

async function executeRun(
  run: PlannedRun,
  now: Date,
  context: RuleContext
): Promise<{ fired: boolean; failed: boolean }> {
  let claimed;
  try {
    claimed = await claimRun({
      rule_id: run.rule.id,
      dedupe_key: run.dedupeKey,
      record_type: run.candidate.recordType,
      record_id: run.candidate.recordId,
      record_label: run.candidate.label.slice(0, 200),
      summary: '',
      status: 'done',
    });
  } catch {
    return { fired: false, failed: true };
  }

  // Another tab (or an earlier pass) already acted on this exact event.
  if (!claimed) return { fired: false, failed: false };

  const outcomes: ActionOutcome[] = [];
  for (const action of run.actions) {
    outcomes.push(await executeAction(run, action, now, context));
  }

  const failed = outcomes.filter((outcome) => outcome.error !== null);
  const summary = outcomes
    .map((outcome) => outcome.phrase)
    .join(ar.automation.logSummaryJoin)
    .slice(0, 400);

  try {
    await finishRun(claimed.id, {
      summary,
      status: failed.length > 0 ? 'failed' : 'done',
      error: failed.length > 0 ? (failed[0]?.error ?? null) : null,
    });
  } catch {
    return { fired: true, failed: true };
  }

  return { fired: true, failed: failed.length > 0 };
}

let inFlight: Promise<AutomationPassResult> | null = null;

/**
 * One pass over every active rule. Concurrent callers share the pass in flight, so a
 * screen mounting while the catch-up is running does not start a second one.
 */
export function runAutomationPass(now: Date = new Date()): Promise<AutomationPassResult> {
  if (inFlight) return inFlight;
  const pass = executePass(now).finally(() => {
    inFlight = null;
  });
  inFlight = pass;
  return pass;
}

async function executePass(now: Date): Promise<AutomationPassResult> {
  const result: AutomationPassResult = { fired: 0, failed: 0, skipped: 0 };

  const rules = await listRules();
  const active = rules.filter((rule) => rule.isActive);
  if (active.length === 0) return result;

  const today = todayInCairo(now);
  const [deals, leads, invoices, stages, members, doneKeyList] = await Promise.all([
    listDeals(),
    listLeads(),
    listInvoices(),
    ensureAndListStages(),
    listMembers(),
    listRunKeys(),
  ]);

  const context: RuleContext = { stages, members };
  const candidates = [
    ...dealCandidates(deals),
    ...leadCandidates(leads),
    ...invoiceCandidates(invoices, today),
  ];

  const planned = planRuns({
    rules: active,
    candidates,
    doneKeys: new Set(doneKeyList),
  });

  for (const plannedRun of planned) {
    const outcome = await executeRun(plannedRun, now, context);
    if (outcome.fired) result.fired += 1;
    else result.skipped += 1;
    if (outcome.failed) result.failed += 1;
  }

  return result;
}
