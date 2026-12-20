import {
  STALL_AFTER_DAYS,
  type HistoryPoint,
  type MemberMetrics,
  type StalledDeal,
  type TeamPerformancePayload,
} from './types';

/**
 * The same arithmetic `team_performance` does, in the browser.
 *
 * It exists for one reason: the function may not be deployed on a project yet, and the screen
 * must still answer. Both paths feed the same `TeamPerformancePayload`, so every screen above
 * this file is blind to which one ran; `fallback.test.ts` holds the two to the same numbers.
 *
 * Definitions are copied from the migration, because a figure that means one thing in the
 * function and another here is worse than no figure:
 *   leadsOwned      leads whose owner is the member, whenever they arrived
 *   leadsTouched    those with an updated_at inside the range
 *   followupsDue    open tasks with a due date inside the range
 *   followupsOverdue open tasks whose due date passed before today (or before the range ends)
 *   dealsOpen       deals in a stage that is neither won nor lost
 *   dealsWon/Lost   closed inside the range, dated by created_at like the forecast screen
 *   lastActivityAt  the latest of their task, lead and deal timestamps
 */

export interface RawLeadRow {
  id: string;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface RawActivityRow {
  assigned_to: string | null;
  lead_id: string | null;
  due_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface RawDealRow {
  id: string;
  title: string;
  owner_id: string | null;
  lead_id: string | null;
  stage_id: string;
  amount_minor: number;
  created_at: string;
  updated_at: string;
}

export interface RawStageRow {
  id: string;
  is_won: boolean;
  is_lost: boolean;
}

export interface RawTargetRow {
  user_id: string;
  period_start: string;
  target_minor: number;
}

export interface PerformanceInput {
  memberIds: readonly string[];
  leads: readonly RawLeadRow[];
  activities: readonly RawActivityRow[];
  deals: readonly RawDealRow[];
  stages: readonly RawStageRow[];
  targets: readonly RawTargetRow[];
  fromKey: string;
  toKey: string;
  todayKey: string;
}

const HISTORY_MONTHS = 6;
const DAY_MS = 86_400_000;

function cairoOffsetMs(instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? '0');
  const asUtc = Date.UTC(
    read('year'),
    read('month') - 1,
    read('day'),
    read('hour') % 24,
    read('minute'),
    read('second')
  );
  return asUtc - instant.getTime();
}

/** The instant a Cairo day starts, as an ISO string. */
export function cairoDayStart(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const guess = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, 0, 0);
  const offset = cairoOffsetMs(new Date(guess));
  return new Date(guess - offset).toISOString();
}

function addDays(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const next = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days));
  return next.toISOString().slice(0, 10);
}

function monthKeyOf(dayKey: string): string {
  return dayKey.slice(0, 7);
}

function shiftMonth(monthKey: string, months: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1 + months, 1));
  return shifted.toISOString().slice(0, 7);
}

function monthStart(monthKey: string): string {
  return `${monthKey}-01`;
}

function inRange(value: string | null, fromTs: string, toTs: string): boolean {
  if (!value) return false;
  return value >= fromTs && value < toTs;
}

function latest(current: string | null, candidate: string | null | undefined): string | null {
  if (!candidate) return current;
  if (!current) return candidate;
  return candidate > current ? candidate : current;
}

export function buildPerformancePayload(input: PerformanceInput): TeamPerformancePayload {
  const fromTs = cairoDayStart(input.fromKey);
  const toTs = cairoDayStart(addDays(input.toKey, 1));
  const lateDay = input.todayKey < input.toKey ? input.todayKey : input.toKey;
  const lateTs = cairoDayStart(lateDay);
  const todayMs = new Date(cairoDayStart(input.todayKey)).getTime();

  const stageById = new Map(input.stages.map((stage) => [stage.id, stage]));
  const members = new Map<string, MemberMetrics>();
  for (const userId of input.memberIds) {
    members.set(userId, {
      userId,
      leadsOwned: 0,
      leadsTouched: 0,
      followupsDue: 0,
      followupsOverdue: 0,
      dealsOpen: 0,
      dealsWon: 0,
      dealsLost: 0,
      wonMinor: 0,
      targetMinor: 0,
      lastActivityAt: null,
      leadsCreated: 0,
      leadsConverted: 0,
      leadsStale: 0,
      firstResponseMinutes: null,
      followupsOnTime: 0,
      followupsSettled: 0,
    });
  }

  const lastLead = new Map<string, string>();
  const lastCreated = new Map<string, string>();
  const lastCompleted = new Map<string, string>();
  const lastDeal = new Map<string, string>();

  for (const lead of input.leads) {
    if (!lead.owner_id) continue;
    const member = members.get(lead.owner_id);
    if (!member) continue;
    member.leadsOwned += 1;
    if (inRange(lead.updated_at, fromTs, toTs)) member.leadsTouched += 1;
    if (inRange(lead.created_at, fromTs, toTs)) {
      member.leadsCreated = (member.leadsCreated ?? 0) + 1;
    } else if (lead.updated_at < fromTs) {
      member.leadsStale = (member.leadsStale ?? 0) + 1;
    }
    lastLead.set(lead.owner_id, latest(lastLead.get(lead.owner_id) ?? null, lead.updated_at) ?? '');
  }

  for (const activity of input.activities) {
    if (!activity.assigned_to) continue;
    const member = members.get(activity.assigned_to);
    if (!member) continue;
    if (activity.completed_at === null) {
      if (inRange(activity.due_at, fromTs, toTs)) member.followupsDue += 1;
      if (activity.due_at && activity.due_at < lateTs) member.followupsOverdue += 1;
    }
    if (inRange(activity.due_at, fromTs, toTs)) {
      member.followupsSettled = (member.followupsSettled ?? 0) + 1;
      if (activity.completed_at && activity.completed_at <= (activity.due_at ?? '')) {
        member.followupsOnTime = (member.followupsOnTime ?? 0) + 1;
      }
    }
    lastCreated.set(
      activity.assigned_to,
      latest(lastCreated.get(activity.assigned_to) ?? null, activity.created_at) ?? ''
    );
    if (activity.completed_at) {
      lastCompleted.set(
        activity.assigned_to,
        latest(lastCompleted.get(activity.assigned_to) ?? null, activity.completed_at) ?? ''
      );
    }
  }

  const stalled: StalledDeal[] = [];
  for (const deal of input.deals) {
    if (!deal.owner_id) continue;
    const member = members.get(deal.owner_id);
    if (!member) continue;
    const stage = stageById.get(deal.stage_id);
    const won = Boolean(stage?.is_won);
    const lost = Boolean(stage?.is_lost);
    if (!won && !lost) {
      member.dealsOpen += 1;
      const since = new Date(deal.updated_at).getTime();
      if (Number.isFinite(since)) {
        const daysStalled = Math.floor((todayMs - since) / DAY_MS);
        if (daysStalled >= STALL_AFTER_DAYS) {
          stalled.push({
            dealId: deal.id,
            title: deal.title,
            ownerId: deal.owner_id,
            amountMinor: Number(deal.amount_minor ?? 0),
            daysStalled,
          });
        }
      }
    }
    if (inRange(deal.created_at, fromTs, toTs)) {
      if (won) {
        member.dealsWon += 1;
        member.wonMinor += Number(deal.amount_minor ?? 0);
      }
      if (lost) member.dealsLost += 1;
    }
    lastDeal.set(deal.owner_id, latest(lastDeal.get(deal.owner_id) ?? null, deal.updated_at) ?? '');
  }

  for (const target of input.targets) {
    const member = members.get(target.user_id);
    if (!member) continue;
    const day = target.period_start.slice(0, 10);
    if (day >= input.fromKey && day <= input.toKey) {
      member.targetMinor += Number(target.target_minor ?? 0);
    }
  }

  // Conversion and response speed are about a lead, so they are worked out per lead and
  // attributed to the member who owns it.
  const leadOwner = new Map<string, string>();
  for (const lead of input.leads) {
    if (lead.owner_id) leadOwner.set(lead.id, lead.owner_id);
  }
  const convertedLeadIds = new Set<string>();
  for (const deal of input.deals) {
    if (deal.lead_id && leadOwner.has(deal.lead_id)) convertedLeadIds.add(deal.lead_id);
  }
  const firstContact = new Map<string, string>();
  for (const activity of input.activities) {
    if (!activity.lead_id) continue;
    const current = firstContact.get(activity.lead_id);
    if (!current || activity.created_at < current) {
      firstContact.set(activity.lead_id, activity.created_at);
    }
  }
  // Both figures are about a lead that arrived inside the window, so they are counted on that
  // cohort only: a lead that arrived in March and closed in December is not December's
  // conversion, and counting it would let a month inherit another month's work.
  const responseMinutes = new Map<string, number[]>();
  for (const lead of input.leads) {
    if (!lead.owner_id) continue;
    const member = members.get(lead.owner_id);
    if (!member) continue;
    if (!inRange(lead.created_at, fromTs, toTs)) continue;
    if (convertedLeadIds.has(lead.id)) {
      member.leadsConverted = (member.leadsConverted ?? 0) + 1;
    }
    const contacted = firstContact.get(lead.id);
    if (!contacted) continue;
    const minutes = (new Date(contacted).getTime() - new Date(lead.created_at).getTime()) / 60000;
    if (!Number.isFinite(minutes) || minutes < 0) continue;
    const list = responseMinutes.get(lead.owner_id) ?? [];
    list.push(minutes);
    responseMinutes.set(lead.owner_id, list);
  }
  for (const [userId, minutes] of responseMinutes) {
    const member = members.get(userId);
    if (!member) continue;
    const sorted = [...minutes].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    member.firstResponseMinutes =
      sorted.length % 2 === 0
        ? Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2)
        : Math.round(sorted[middle] ?? 0);
  }

  for (const member of members.values()) {
    member.lastActivityAt = [
      lastLead.get(member.userId) ?? null,
      lastCreated.get(member.userId) ?? null,
      lastCompleted.get(member.userId) ?? null,
      lastDeal.get(member.userId) ?? null,
    ].reduce<string | null>((acc, value) => latest(acc, value), null);
  }

  const history: HistoryPoint[] = [];
  const endMonth = monthKeyOf(input.toKey);
  for (const userId of input.memberIds) {
    for (let back = HISTORY_MONTHS - 1; back >= 0; back -= 1) {
      const month = shiftMonth(endMonth, -back);
      const monthFrom = cairoDayStart(monthStart(month));
      const monthTo = cairoDayStart(monthStart(shiftMonth(month, 1)));
      let leadsTouched = 0;
      for (const lead of input.leads) {
        if (lead.owner_id === userId && inRange(lead.updated_at, monthFrom, monthTo)) {
          leadsTouched += 1;
        }
      }
      let dealsWon = 0;
      let wonMinor = 0;
      for (const deal of input.deals) {
        if (deal.owner_id !== userId) continue;
        if (!inRange(deal.created_at, monthFrom, monthTo)) continue;
        if (stageById.get(deal.stage_id)?.is_won) {
          dealsWon += 1;
          wonMinor += Number(deal.amount_minor ?? 0);
        }
      }
      let targetMinor = 0;
      for (const target of input.targets) {
        if (target.user_id !== userId) continue;
        if (monthKeyOf(target.period_start.slice(0, 10)) === month) {
          targetMinor += Number(target.target_minor ?? 0);
        }
      }
      history.push({ userId, month, leadsTouched, dealsWon, wonMinor, targetMinor });
    }
  }

  return {
    from: input.fromKey,
    to: input.toKey,
    members: [...members.values()].sort((a, b) => a.userId.localeCompare(b.userId)),
    history,
    stalled: stalled.sort((a, b) => b.daysStalled - a.daysStalled || b.amountMinor - a.amountMinor),
  };
}
