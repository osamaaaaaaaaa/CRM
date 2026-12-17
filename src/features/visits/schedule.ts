import { cairoDateKey } from '../reminders/schedule';
import type { UnitVisit } from './types';

export type VisitBucket = 'today' | 'upcoming' | 'past';

/**
 * The moment a visit happens, read the way every other screen reads it.
 *
 * A visit mirrors itself into an activity, and the reminders and activities screens show
 * that activity's `due_at`. When the two ever disagree the visit screen used to be the odd
 * one out, so the visit now takes its time from the activity it is linked to and keeps
 * `scheduled_at` as the fallback for a visit whose activity is gone. One appointment, one
 * instant, whatever screen it is read on.
 */
export function effectiveScheduledAt(
  visit: Pick<UnitVisit, 'scheduled_at' | 'activity_id'>,
  dueByActivity: ReadonlyMap<string, string> = new Map()
): string {
  const linked = visit.activity_id ? dueByActivity.get(visit.activity_id) : undefined;
  return linked ?? visit.scheduled_at;
}

/**
 * Today and upcoming are Cairo calendar days, the same clock the reminders screen uses, so a
 * visit at 9pm in Cairo does not slip into "tomorrow" for a browser running in UTC.
 */
export function visitBucket(
  visit: UnitVisit,
  now: Date,
  dueByActivity: ReadonlyMap<string, string> = new Map()
): VisitBucket {
  const when = new Date(effectiveScheduledAt(visit, dueByActivity));
  if (Number.isNaN(when.getTime())) return 'past';
  const day = cairoDateKey(when);
  const today = cairoDateKey(now);
  if (day === today) return 'today';
  return when.getTime() >= now.getTime() ? 'upcoming' : 'past';
}

export function isOpen(visit: UnitVisit): boolean {
  return visit.status === 'scheduled';
}
