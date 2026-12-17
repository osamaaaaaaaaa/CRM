/**
 * Reminder scheduling on Cairo wall clock.
 *
 * Instants are stored as `timestamptz` (UTC). Every preset, bucket and input
 * value is computed against Africa/Cairo so "بكرة الصبح ٩" means 09:00 in Cairo
 * whatever timezone the browser or the server happens to run in.
 */
export const CAIRO_TIME_ZONE = 'Africa/Cairo';

export type ReminderBucket = 'overdue' | 'today' | 'upcoming' | 'done';

export interface WallClock {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: CAIRO_TIME_ZONE,
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function readParts(instant: Date): WallClock & { second: number } {
  const parts = partsFormatter.formatToParts(instant);
  const read = (type: string): number => {
    const found = parts.find((part) => part.type === type);
    return found ? Number(found.value) : 0;
  };
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    // Some engines render midnight as 24 with hour12: false.
    hour: read('hour') % 24,
    minute: read('minute'),
    second: read('second'),
  };
}

function zoneOffsetMs(instant: Date): number {
  const parts = readParts(instant);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

export function cairoWallClock(instant: Date): WallClock {
  const { year, month, day, hour, minute } = readParts(instant);
  return { year, month, day, hour, minute };
}

/** `YYYY-MM-DD` for the Cairo calendar day that holds `instant`. */
export function cairoDateKey(instant: Date): string {
  const { year, month, day } = readParts(instant);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The Cairo midnight that starts the calendar day holding `instant`. */
export function cairoDayStart(instant: Date): Date {
  const { year, month, day } = cairoWallClock(instant);
  return fromCairoWallClock({ year, month, day, hour: 0, minute: 0 });
}

/** The Cairo midnight `days` days after the one holding `instant` (negative goes back). */
export function addCairoDays(instant: Date, days: number): Date {
  const { year, month, day } = cairoWallClock(instant);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return fromCairoWallClock({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: 0,
    minute: 0,
  });
}

/** The instant whose Cairo wall clock is exactly `wall`. */
export function fromCairoWallClock(wall: WallClock): Date {
  const naive = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, 0);
  const firstGuess = naive - zoneOffsetMs(new Date(naive));
  // A second pass settles the offset across a DST boundary.
  const secondGuess = naive - zoneOffsetMs(new Date(firstGuess));
  return new Date(secondGuess);
}

/**
 * `dayOffset` Cairo days from `instant`, at the given Cairo hour and minute.
 * The date arithmetic runs at noon so a DST switch never lands on a missing hour.
 */
export function cairoDayAt(instant: Date, dayOffset: number, hour: number, minute = 0): Date {
  const wall = readParts(instant);
  const shifted = readParts(
    new Date(Date.UTC(wall.year, wall.month - 1, wall.day + dayOffset, 12, 0, 0))
  );
  return fromCairoWallClock({
    year: shifted.year,
    month: shifted.month,
    day: shifted.day,
    hour,
    minute,
  });
}

export function bucketFor(
  dueAt: string | null | undefined,
  completedAt: string | null | undefined,
  now: Date
): ReminderBucket {
  if (completedAt) return 'done';
  if (!dueAt) return 'upcoming';
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return 'upcoming';
  if (due.getTime() < now.getTime()) return 'overdue';
  return cairoDateKey(due) === cairoDateKey(now) ? 'today' : 'upcoming';
}

export type ReminderPreset =
  'in_1_hour' | 'tonight' | 'tomorrow_morning' | 'in_3_days' | 'next_week';

export const REMINDER_PRESETS: readonly ReminderPreset[] = [
  'in_1_hour',
  'tonight',
  'tomorrow_morning',
  'in_3_days',
  'next_week',
];

export function presetDueAt(preset: ReminderPreset, now: Date): Date {
  switch (preset) {
    case 'in_1_hour':
      return new Date(now.getTime() + 60 * 60 * 1000);
    case 'tonight': {
      const evening = cairoDayAt(now, 0, 18);
      return evening.getTime() > now.getTime() ? evening : cairoDayAt(now, 1, 18);
    }
    case 'tomorrow_morning':
      return cairoDayAt(now, 1, 9);
    case 'in_3_days':
      return cairoDayAt(now, 3, 10);
    case 'next_week':
      return cairoDayAt(now, 7, 9);
  }
}

export type SnoozeChoice = 'in_1_hour' | 'in_3_hours' | 'tomorrow_morning' | 'next_week';

export const SNOOZE_CHOICES: readonly SnoozeChoice[] = [
  'in_1_hour',
  'in_3_hours',
  'tomorrow_morning',
  'next_week',
];

export function snoozeDueAt(choice: SnoozeChoice, now: Date): Date {
  switch (choice) {
    case 'in_1_hour':
      return new Date(now.getTime() + 60 * 60 * 1000);
    case 'in_3_hours':
      return new Date(now.getTime() + 3 * 60 * 60 * 1000);
    case 'tomorrow_morning':
      return cairoDayAt(now, 1, 9);
    case 'next_week':
      return cairoDayAt(now, 7, 9);
  }
}

/** `YYYY-MM-DDTHH:mm` for a `datetime-local` input, read off the Cairo clock. */
export function toDateTimeInputValue(instant: Date): string {
  const { year, month, day, hour, minute } = readParts(instant);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

/** Reads a `datetime-local` value as Cairo wall clock, never as browser local time. */
export function parseDateTimeInputValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  if (!year || !month || !day || !hour || !minute) return null;
  const wall: WallClock = {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour),
    minute: Number(minute),
  };
  if (
    wall.month < 1 ||
    wall.month > 12 ||
    wall.day < 1 ||
    wall.day > 31 ||
    wall.hour > 23 ||
    wall.minute > 59
  ) {
    return null;
  }
  const parsed = fromCairoWallClock(wall);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function minutesUntil(dueAt: string | null | undefined, now: Date): number | null {
  if (!dueAt) return null;
  const due = new Date(dueAt).getTime();
  if (Number.isNaN(due)) return null;
  return Math.round((due - now.getTime()) / 60000);
}

export interface ReminderBucketCounts {
  overdue: number;
  today: number;
  upcoming: number;
}

export function countBuckets(
  items: ReadonlyArray<{ due_at: string | null; completed_at: string | null }>,
  now: Date
): ReminderBucketCounts {
  const counts: ReminderBucketCounts = { overdue: 0, today: 0, upcoming: 0 };
  for (const item of items) {
    const bucket = bucketFor(item.due_at, item.completed_at, now);
    if (bucket === 'done') continue;
    counts[bucket] += 1;
  }
  return counts;
}
