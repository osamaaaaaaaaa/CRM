/**
 * Why a client is on today's list, and where they sit in it.
 *
 * The screen is a worklist, so every row has to answer one question: what happened on this
 * record that nobody has handled yet. A reason is built from records and never from a status
 * word: a follow-up date that passed with no contact after it, a quotation that went out and
 * nothing came back, visits that ended in silence, two calls nobody answered. A lead whose
 * records hold none of these is not on the list at all, which is why there is no
 * «لم يتم التواصل» catch-all — that sentence would be a row with no work behind it.
 */
import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';
import { cairoDateKey } from '../reminders/schedule';
import { sentenceNumberLocale } from '../../lib/locale';

/** A touch is something said to the customer; a note or a task is not. */
export const CONTACT_KINDS = ['call', 'whatsapp', 'meeting', 'email'] as const;

export type TodayReasonKind =
  | 'quote_silent'
  | 'follow_up_overdue'
  | 'callback_promised'
  | 'no_answer_repeat'
  | 'visit_silent'
  | 'awaiting_first_call'
  | 'follow_up_today';

export interface TodayReason {
  kind: TodayReasonKind;
  /** Whole Cairo days since the fact this reason names. */
  days: number;
  quoteNumber?: string | null;
  visits?: number;
  attempts?: number;
}

/** Everything the ranking is allowed to look at on one lead, all of it read from records. */
export interface LeadFacts {
  id: string;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  priority: string;
  status: string;
  createdAt: string;
  nextFollowUpAt: string | null;
  /** The last time we spoke to them, from a completed call, WhatsApp, meeting or email. */
  lastContactAt: string | null;
  /** Outcomes of those touches, newest first. */
  recentOutcomes: string[];
  contactCount: number;
  /** Visits that actually happened, and when the last one was. */
  completedVisits: number;
  lastVisitAt: string | null;
  /** The newest quotation still waiting for an answer on a deal of this lead. */
  quote: { number: string | null; issuedAt: string; totalMinor: number } | null;
}

const MS_PER_DAY = 86_400_000;

/** A quotation with no answer for this long is a client who is deciding somewhere else. */
export const QUOTE_SILENT_DAYS = 4;
/** A visit this long ago with nothing after it means nobody followed the visit up. */
export const VISIT_SILENT_DAYS = 3;
/** Two unanswered calls in a row is a pattern, not one bad moment. */
export const NO_ANSWER_ATTEMPTS = 2;
/** The statuses that mean nobody has worked this lead yet. */
export const AWAITING_STATUSES = ['new', 'contacted'];

/**
 * Whole Cairo calendar days from an instant to now. Calendar days, not 24-hour spans: a
 * follow-up at 11pm yesterday is one day late at 9am, not ten hours late.
 */
export function cairoDaysSince(iso: string, now: Date): number {
  const from = Date.parse(`${cairoDateKey(new Date(iso))}T00:00:00Z`);
  const to = Date.parse(`${cairoDateKey(now)}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / MS_PER_DAY);
}

function trailingNoAnswers(outcomes: readonly string[]): number {
  let count = 0;
  for (const outcome of outcomes) {
    if (outcome !== 'no_answer') break;
    count += 1;
  }
  return count;
}

/**
 * The one reason this lead is on the list today, or null when nothing on the record asks for
 * a call. The order is the order of how much is at stake: a quotation nobody answered is
 * money on the table, a passed follow-up is a promise we broke, and a lead that has simply
 * never been called is the cheapest thing to fix.
 */
export function leadReason(facts: LeadFacts, now: Date): TodayReason | null {
  const lastContact = facts.lastContactAt ? new Date(facts.lastContactAt) : null;

  if (facts.quote) {
    const quoteDays = cairoDaysSince(facts.quote.issuedAt, now);
    const quietSinceQuote =
      lastContact === null || lastContact.getTime() <= new Date(facts.quote.issuedAt).getTime();
    if (quoteDays >= QUOTE_SILENT_DAYS && quietSinceQuote) {
      return { kind: 'quote_silent', days: quoteDays, quoteNumber: facts.quote.number };
    }
  }

  if (facts.nextFollowUpAt) {
    const due = new Date(facts.nextFollowUpAt);
    const late = cairoDaysSince(facts.nextFollowUpAt, now);
    // A follow-up is only still owed if nothing happened on the lead after its own date.
    const handled = lastContact !== null && lastContact.getTime() >= due.getTime();
    if (!handled && late > 0) return { kind: 'follow_up_overdue', days: late };
    if (!handled && late === 0) return { kind: 'follow_up_today', days: 0 };
  }

  const attempts = trailingNoAnswers(facts.recentOutcomes);
  const quietDays = facts.lastContactAt ? cairoDaysSince(facts.lastContactAt, now) : 0;

  if (facts.recentOutcomes[0] === 'callback' && quietDays >= 1) {
    return { kind: 'callback_promised', days: quietDays };
  }

  if (attempts >= NO_ANSWER_ATTEMPTS && quietDays >= 1) {
    return { kind: 'no_answer_repeat', days: quietDays, attempts };
  }

  if (facts.completedVisits > 0 && facts.lastVisitAt) {
    const sinceVisit = cairoDaysSince(facts.lastVisitAt, now);
    const touchedAfterVisit =
      lastContact !== null && lastContact.getTime() >= new Date(facts.lastVisitAt).getTime();
    if (sinceVisit >= VISIT_SILENT_DAYS && !touchedAfterVisit) {
      return { kind: 'visit_silent', days: sinceVisit, visits: facts.completedVisits };
    }
  }

  // A lead nobody has called, whatever its age: the first call is the cheapest work on the
  // board and the one that is forgotten most easily. A lead with a follow-up already booked
  // for a later day is not waiting on anyone today, so it stays off the list until that day.
  const bookedLater =
    facts.nextFollowUpAt !== null && cairoDaysSince(facts.nextFollowUpAt, now) < 0;
  if (facts.contactCount === 0 && AWAITING_STATUSES.includes(facts.status) && !bookedLater) {
    return { kind: 'awaiting_first_call', days: cairoDaysSince(facts.createdAt, now) };
  }

  return null;
}

/**
 * Where the row sits in the list.
 *
 * The reason sets the base, because the reasons are already ordered by what is at stake: a
 * quotation nobody answered is money on the table, and a lead nobody has called yet is the
 * cheapest thing on the list. Days of silence then move the row, two points a day, because the
 * same reason is not equally urgent on day two and day twenty — and after two weeks of silence
 * that lateness is allowed to overturn a tier, since a month-old broken promise is worse than a
 * quotation sent last Tuesday. Days stop counting at fourteen so one ancient record cannot sit
 * at the top of the list forever. Priority is a tiebreaker inside a tier: it is worth four
 * points, less than the smallest gap between two tiers, so it can never lift a quiet record
 * over a live one.
 */
const BASE_SCORE: Record<TodayReasonKind, number> = {
  quote_silent: 45,
  follow_up_overdue: 38,
  callback_promised: 32,
  no_answer_repeat: 26,
  visit_silent: 20,
  awaiting_first_call: 24,
  follow_up_today: 8,
};

const DAYS_CAP = 14;
const POINTS_PER_DAY = 2;
const PRIORITY_BONUS = 4;

export function leadScore(reason: TodayReason, facts: LeadFacts): number {
  const urgency = BASE_SCORE[reason.kind] + Math.min(reason.days, DAYS_CAP) * POINTS_PER_DAY;
  return facts.priority === 'high' ? urgency + PRIORITY_BONUS : urgency;
}

const arabicNumber = new Intl.NumberFormat(sentenceNumberLocale(), { useGrouping: false });

/** A count the way the sentence around it reads it: «يوم»، «يومين»، «٦ أيام». */
function dayPhrase(days: number): string {
  if (days === 1) return t.today.units.day;
  if (days === 2) return t.today.units.twoDays;
  return fillTemplate(t.today.units.days, { count: arabicNumber.format(days) });
}

function unitPhrase(visits: number): string {
  if (visits === 1) return t.today.units.oneUnit;
  if (visits === 2) return t.today.units.twoUnits;
  return fillTemplate(t.today.units.units, { count: arabicNumber.format(visits) });
}

function attemptPhrase(attempts: number): string {
  if (attempts === 2) return t.today.units.twoAttempts;
  return fillTemplate(t.today.units.attempts, { count: arabicNumber.format(attempts) });
}

/** The one line under the client's name: the fact that put them here, in their own numbers. */
export function describeReason(reason: TodayReason): string {
  const when = dayPhrase(reason.days);
  switch (reason.kind) {
    case 'quote_silent':
      return reason.quoteNumber
        ? fillTemplate(t.today.reasons.quoteSilent, { number: reason.quoteNumber, when })
        : fillTemplate(t.today.reasons.quoteSilentPlain, { when });
    case 'follow_up_overdue':
      return fillTemplate(t.today.reasons.followUpOverdue, { when });
    case 'follow_up_today':
      return t.today.reasons.followUpToday;
    case 'callback_promised':
      return fillTemplate(t.today.reasons.callbackPromised, { when });
    case 'no_answer_repeat':
      return fillTemplate(t.today.reasons.noAnswerRepeat, {
        attempts: attemptPhrase(reason.attempts ?? NO_ANSWER_ATTEMPTS),
        when,
      });
    case 'visit_silent':
      return fillTemplate(t.today.reasons.visitSilent, {
        visits: unitPhrase(reason.visits ?? 1),
        when,
      });
    case 'awaiting_first_call':
      return reason.days === 0
        ? t.today.reasons.awaitingFirstCallToday
        : fillTemplate(t.today.reasons.awaitingFirstCall, { when });
  }
}

/** A deal has stopped moving when nothing at all touched it for a week. */
export const DEAL_STALLED_DAYS = 7;

/** Days since the last thing that happened on a deal: its last edit or its last touch. */
export function dealStillDays(updatedAt: string, lastTouchAt: string | null, now: Date): number {
  const edit = cairoDaysSince(updatedAt, now);
  if (!lastTouchAt) return edit;
  return Math.min(edit, cairoDaysSince(lastTouchAt, now));
}

/** The chase line on an invoice row: how late, and on which invoice. */
export function describeInvoiceReason(
  invoiceNumber: string | null,
  daysLate: number,
  invoiceCount: number
): string {
  const when = dayPhrase(daysLate);
  if (invoiceCount > 1) {
    return fillTemplate(t.today.reasons.invoiceMany, {
      count: arabicNumber.format(invoiceCount),
      when,
    });
  }
  if (invoiceNumber) {
    return fillTemplate(t.today.reasons.invoiceLate, { number: invoiceNumber, when });
  }
  return fillTemplate(t.today.reasons.invoiceLatePlain, { when });
}

export function describeDealStill(daysStill: number): string {
  return fillTemplate(t.today.reasons.dealStill, { when: dayPhrase(daysStill) });
}
