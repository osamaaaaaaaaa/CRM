import { ar } from '../../i18n/ar';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';
import { formatActivityKind, formatSourceLabel } from '../../lib/options';
import type { Activity } from '../activities/types';
import type { Deal, PipelineStage } from '../deals/types';
import type { Lead } from '../leads/types';
import type { AiActivitySnapshot, AiRecordSnapshot } from './types';

/**
 * Turns a lead or a deal into the compact snapshot the edge function prompts
 * with. Everything is already formatted in Arabic here, so the model reads
 * labels instead of raw enum keys, and nothing is invented: a field the record
 * does not have stays `null` and the prompt tells the model to leave it out.
 */

const MAX_ACTIVITIES = 6;
const MAX_NOTES = 600;

function daysSince(iso: string, now: number): number | null {
  const created = new Date(iso).getTime();
  if (Number.isNaN(created)) return null;
  return Math.max(0, Math.floor((now - created) / 86_400_000));
}

function recentActivities(activities: Activity[]): AiActivitySnapshot[] {
  return [...activities]
    .sort((a, b) => activityTime(b) - activityTime(a))
    .slice(0, MAX_ACTIVITIES)
    .map((activity) => ({
      kind: formatActivityKind(activity.kind),
      subject: activity.subject,
      when: formatCairoDateTime(activity.due_at ?? activity.created_at),
      done: activity.completed_at !== null,
    }));
}

function activityTime(activity: Activity): number {
  const iso = activity.due_at ?? activity.created_at;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = ar.leads.statuses;
  return labels[status] ?? status;
}

function priorityLabel(priority: string): string {
  const labels: Record<string, string> = ar.common.priorities;
  return labels[priority] ?? priority;
}

function notesOf(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  return trimmed.slice(0, MAX_NOTES);
}

export function buildLeadSnapshot(
  lead: Lead,
  activities: Activity[],
  now: number = Date.now()
): AiRecordSnapshot {
  return {
    kind: 'lead',
    name: lead.name,
    company: lead.company_name,
    jobTitle: lead.job_title,
    phone: lead.whatsapp ?? lead.phone,
    email: lead.email,
    source: lead.source ? formatSourceLabel(lead.source) : null,
    stage: statusLabel(lead.status),
    priority: priorityLabel(lead.priority),
    amount: lead.amount_minor === null ? null : formatMoneyEGP(lead.amount_minor),
    createdAt: formatCairoDate(lead.created_at),
    nextFollowUp: lead.next_follow_up_at ? formatCairoDateTime(lead.next_follow_up_at) : null,
    daysOpen: daysSince(lead.created_at, now),
    notes: notesOf(lead.notes),
    activities: recentActivities(activities.filter((activity) => activity.lead_id === lead.id)),
  };
}

export function buildDealSnapshot(
  deal: Deal,
  stage: PipelineStage | undefined,
  activities: Activity[],
  now: number = Date.now()
): AiRecordSnapshot {
  return {
    kind: 'deal',
    name: deal.title,
    company: null,
    jobTitle: null,
    phone: null,
    email: null,
    source: null,
    stage: stage ? `${stage.name} (${stage.probability}%)` : null,
    priority: priorityLabel(deal.priority),
    amount: formatMoneyEGP(deal.amount_minor),
    createdAt: formatCairoDate(deal.created_at),
    nextFollowUp: deal.expected_close_date ? formatCairoDate(deal.expected_close_date) : null,
    daysOpen: daysSince(deal.created_at, now),
    notes: notesOf(deal.notes),
    activities: recentActivities(activities.filter((activity) => activity.deal_id === deal.id)),
  };
}
