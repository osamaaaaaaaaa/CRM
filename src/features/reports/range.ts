/**
 * Report date ranges on the Cairo calendar.
 *
 * A range is a pair of Cairo days (`YYYY-MM-DD`, both inclusive) plus the
 * instants they stand for: the start of the first day and the start of the day
 * after the last, so a query can use `>= fromIso and < toIso` and never lose a
 * record because of the hour it was created at.
 */
import { cairoDateKey, cairoWallClock, fromCairoWallClock } from '../reminders/schedule';

export type RangePreset =
  'last_7' | 'last_30' | 'last_90' | 'this_month' | 'last_month' | 'this_year' | 'custom';

export const RANGE_PRESETS: readonly RangePreset[] = [
  'last_7',
  'last_30',
  'last_90',
  'this_month',
  'last_month',
  'this_year',
  'custom',
];

export interface RangeBounds {
  /** First Cairo day in the range, inclusive. */
  fromKey: string;
  /** Last Cairo day in the range, inclusive. */
  toKey: string;
  /** Start of `fromKey` in Cairo. */
  fromIso: string;
  /** Start of the day after `toKey` in Cairo: the exclusive end of the range. */
  toIso: string;
  days: number;
}

export interface CustomRangeInput {
  from?: string;
  to?: string;
}

const DAY_MS = 86_400_000;
const KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function keyParts(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split('-').map(Number);
  return { year: year ?? 1970, month: month ?? 1, day: day ?? 1 };
}

function keyToUtcMs(key: string): number {
  const { year, month, day } = keyParts(key);
  return Date.UTC(year, month - 1, day);
}

export function isDayKey(value: string | undefined | null): value is string {
  return typeof value === 'string' && KEY_PATTERN.test(value);
}

/** `dayOffset` days after `key`, staying on the calendar (no timezone involved). */
export function shiftKey(key: string, dayOffset: number): string {
  const shifted = new Date(keyToUtcMs(key) + dayOffset * DAY_MS);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

export function dayCount(fromKey: string, toKey: string): number {
  return Math.round((keyToUtcMs(toKey) - keyToUtcMs(fromKey)) / DAY_MS) + 1;
}

/** The instant at 00:00 Cairo on `key`. */
export function cairoDayStart(key: string): Date {
  const { year, month, day } = keyParts(key);
  return fromCairoWallClock({ year, month, day, hour: 0, minute: 0 });
}

export function cairoDayStartIso(key: string): string {
  return cairoDayStart(key).toISOString();
}

function monthKey(year: number, month: number): string {
  return `${year}-${pad(month)}-01`;
}

function lastDayOfMonth(year: number, month: number): number {
  // Date.UTC with day 0 is the last day of the previous month index, which is
  // `month` when the argument is the 1-based month number.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * The range a preset stands for, measured from `now` on the Cairo calendar.
 * A custom range that is incomplete or backwards falls back to the last 30
 * days instead of showing a broken report.
 */
function presetKeys(
  preset: RangePreset,
  now: Date,
  custom: CustomRangeInput
): { fromKey: string; toKey: string } {
  const today = cairoDateKey(now);
  const wall = cairoWallClock(now);

  switch (preset) {
    case 'last_7':
      return { fromKey: shiftKey(today, -6), toKey: today };
    case 'last_90':
      return { fromKey: shiftKey(today, -89), toKey: today };
    case 'this_month':
      return { fromKey: monthKey(wall.year, wall.month), toKey: today };
    case 'last_month': {
      const year = wall.month === 1 ? wall.year - 1 : wall.year;
      const month = wall.month === 1 ? 12 : wall.month - 1;
      return {
        fromKey: monthKey(year, month),
        toKey: `${year}-${pad(month)}-${pad(lastDayOfMonth(year, month))}`,
      };
    }
    case 'this_year':
      return { fromKey: `${wall.year}-01-01`, toKey: today };
    case 'custom': {
      const from = custom.from;
      const to = custom.to;
      if (isDayKey(from) && isDayKey(to) && from <= to) return { fromKey: from, toKey: to };
      return { fromKey: shiftKey(today, -29), toKey: today };
    }
    case 'last_30':
    default:
      return { fromKey: shiftKey(today, -29), toKey: today };
  }
}

export function resolveRange(
  preset: RangePreset,
  now: Date,
  custom: CustomRangeInput = {}
): RangeBounds {
  const { fromKey, toKey } = presetKeys(preset, now, custom);

  return {
    fromKey,
    toKey,
    fromIso: cairoDayStartIso(fromKey),
    toIso: cairoDayStartIso(shiftKey(toKey, 1)),
    days: dayCount(fromKey, toKey),
  };
}

/** Daily bars stay readable up to about a month; past that the report rolls up. */
export function bucketSizeForDays(days: number): 'day' | 'week' | 'month' {
  if (days <= 31) return 'day';
  if (days <= 120) return 'week';
  return 'month';
}
