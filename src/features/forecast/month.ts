/**
 * Cairo months: the unit a sales target and a forecast are set for.
 *
 * A month is the pair of Cairo days it starts and ends on, resolved through the same
 * `resolveRange` the reports screen uses, so a "month" here and a "this month" report are the
 * same two instants. Every helper is calendar arithmetic, never `new Date(value)` on a local
 * clock, because Egypt switches between UTC+2 and UTC+3.
 */
import { cairoDateKey } from '../reminders/schedule';
import { dayCount, resolveRange, type RangeBounds } from '../reports/range';
import { numberLocale } from '../../lib/locale';

const MONTH_PATTERN = /^\d{4}-\d{2}$/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function isMonthKey(value: string | null | undefined): value is string {
  return typeof value === 'string' && MONTH_PATTERN.test(value);
}

/** The Cairo month `now` falls in, as `yyyy-mm`. */
export function monthKeyOf(now: Date): string {
  return cairoDateKey(now).slice(0, 7);
}

/** `key` moved by `delta` months, staying on the calendar. */
export function shiftMonthKey(key: string, delta: number): string {
  const [year, month] = key.split('-').map(Number);
  const index = (year ?? 1970) * 12 + ((month ?? 1) - 1) + delta;
  const nextYear = Math.floor(index / 12);
  const nextMonth = index - nextYear * 12 + 1;
  return `${nextYear}-${pad(nextMonth)}`;
}

/** The last Cairo day of the month, e.g. `2026-12-31`. */
export function lastDayKey(key: string): string {
  const [year, month] = key.split('-').map(Number);
  const last = new Date(Date.UTC(year ?? 1970, month ?? 1, 0)).getUTCDate();
  return `${key}-${pad(last)}`;
}

/** The two instants a month stands for, in the same shape the reports use for a range. */
export function monthBounds(key: string): RangeBounds {
  return resolveRange('custom', new Date(), { from: `${key}-01`, to: lastDayKey(key) });
}

const monthFormatter = new Intl.DateTimeFormat(numberLocale(), {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

export function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return monthFormatter.format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, 1, 12)));
}

/** The month a stored `date` column falls in, e.g. a deal's expected close date. */
export function monthKeyOfDate(iso: string): string {
  return iso.slice(0, 7);
}

/** How much of the month has passed in Cairo, 0-100: the pace a target is measured against. */
export function monthProgressPct(now: Date, key: string): number {
  const today = cairoDateKey(now);
  const fromKey = `${key}-01`;
  const toKey = lastDayKey(key);
  if (today < fromKey) return 0;
  if (today > toKey) return 100;
  const total = dayCount(fromKey, toKey);
  if (total <= 0) return 0;
  return Math.round((dayCount(fromKey, today) / total) * 100);
}
