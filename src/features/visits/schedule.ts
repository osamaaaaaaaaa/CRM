import { cairoDateKey } from '../reminders/schedule';
import type { UnitVisit } from './types';

export type VisitBucket = 'today' | 'upcoming' | 'past';

/**
 * Today and upcoming are Cairo calendar days, the same clock the reminders screen uses, so a
 * visit at 9pm in Cairo does not slip into "tomorrow" for a browser running in UTC.
 */
export function visitBucket(visit: UnitVisit, now: Date): VisitBucket {
  const when = new Date(visit.scheduled_at);
  if (Number.isNaN(when.getTime())) return 'past';
  const day = cairoDateKey(when);
  const today = cairoDateKey(now);
  if (day === today) return 'today';
  return when.getTime() >= now.getTime() ? 'upcoming' : 'past';
}

export function isOpen(visit: UnitVisit): boolean {
  return visit.status === 'scheduled';
}
