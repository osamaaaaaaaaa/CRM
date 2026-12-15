import { describe, expect, it } from 'vitest';
import {
  bucketFor,
  cairoDateKey,
  cairoWallClock,
  countBuckets,
  fromCairoWallClock,
  minutesUntil,
  parseDateTimeInputValue,
  presetDueAt,
  snoozeDueAt,
  toDateTimeInputValue,
} from './schedule';

/** 15 December 2026, 17:00 in Cairo (UTC+2 in winter). */
const NOW = new Date('2026-12-15T15:00:00.000Z');

describe('Cairo wall clock', () => {
  it('converts a winter wall clock to the right instant', () => {
    const instant = fromCairoWallClock({ year: 2026, month: 12, day: 16, hour: 9, minute: 0 });
    expect(instant.toISOString()).toBe('2026-12-16T07:00:00.000Z');
  });

  it('lands on 09:00 Cairo in summer too, across the DST switch', () => {
    const instant = fromCairoWallClock({ year: 2026, month: 7, day: 15, hour: 9, minute: 0 });
    expect(cairoWallClock(instant)).toEqual({
      year: 2026,
      month: 7,
      day: 15,
      hour: 9,
      minute: 0,
    });
  });

  it('puts a late UTC evening on the next Cairo calendar day', () => {
    expect(cairoDateKey(new Date('2026-12-15T22:30:00.000Z'))).toBe('2026-12-16');
    expect(cairoDateKey(new Date('2026-12-15T21:59:00.000Z'))).toBe('2026-12-15');
  });
});

describe('bucketFor', () => {
  it('marks a past due time as overdue', () => {
    expect(bucketFor('2026-12-15T10:00:00.000Z', null, NOW)).toBe('overdue');
  });

  it('marks later today as today', () => {
    expect(bucketFor('2026-12-15T18:00:00.000Z', null, NOW)).toBe('today');
  });

  it('marks tomorrow as upcoming', () => {
    expect(bucketFor('2026-12-16T07:00:00.000Z', null, NOW)).toBe('upcoming');
  });

  it('marks a completed reminder as done even when its due time passed', () => {
    expect(bucketFor('2026-12-14T10:00:00.000Z', '2026-12-14T11:00:00.000Z', NOW)).toBe('done');
  });

  it('does not call a reminder without a due time overdue', () => {
    expect(bucketFor(null, null, NOW)).toBe('upcoming');
  });

  it('treats an unparseable due time as upcoming instead of throwing', () => {
    expect(bucketFor('not-a-date', null, NOW)).toBe('upcoming');
  });
});

describe('presetDueAt', () => {
  it('schedules an hour from now', () => {
    expect(presetDueAt('in_1_hour', NOW).toISOString()).toBe('2026-12-15T16:00:00.000Z');
  });

  it('schedules tonight at 18:00 Cairo when the evening is still ahead', () => {
    expect(presetDueAt('tonight', NOW).toISOString()).toBe('2026-12-15T16:00:00.000Z');
  });

  it('pushes tonight to tomorrow when 18:00 Cairo has passed', () => {
    const evening = new Date('2026-12-15T19:00:00.000Z');
    expect(presetDueAt('tonight', evening).toISOString()).toBe('2026-12-16T16:00:00.000Z');
  });

  it('schedules tomorrow morning at 09:00 Cairo', () => {
    expect(presetDueAt('tomorrow_morning', NOW).toISOString()).toBe('2026-12-16T07:00:00.000Z');
  });

  it('schedules three days out at 10:00 Cairo', () => {
    expect(presetDueAt('in_3_days', NOW).toISOString()).toBe('2026-12-18T08:00:00.000Z');
  });

  it('schedules next week at 09:00 Cairo', () => {
    expect(presetDueAt('next_week', NOW).toISOString()).toBe('2026-12-22T07:00:00.000Z');
  });
});

describe('snoozeDueAt', () => {
  it('adds one hour', () => {
    expect(snoozeDueAt('in_1_hour', NOW).toISOString()).toBe('2026-12-15T16:00:00.000Z');
  });

  it('adds three hours', () => {
    expect(snoozeDueAt('in_3_hours', NOW).toISOString()).toBe('2026-12-15T18:00:00.000Z');
  });

  it('snoozes to tomorrow morning in Cairo time', () => {
    expect(snoozeDueAt('tomorrow_morning', NOW).toISOString()).toBe('2026-12-16T07:00:00.000Z');
  });

  it('snoozes a week out', () => {
    expect(snoozeDueAt('next_week', NOW).toISOString()).toBe('2026-12-22T07:00:00.000Z');
  });
});

describe('datetime-local values', () => {
  it('reads an input value as Cairo wall clock, not browser local time', () => {
    expect(parseDateTimeInputValue('2026-12-16T09:00')?.toISOString()).toBe(
      '2026-12-16T07:00:00.000Z'
    );
  });

  it('writes an instant back as a Cairo wall clock value', () => {
    expect(toDateTimeInputValue(new Date('2026-12-16T07:00:00.000Z'))).toBe('2026-12-16T09:00');
  });

  it('round-trips a value through both helpers', () => {
    const parsed = parseDateTimeInputValue('2026-07-15T09:30');
    expect(parsed).not.toBeNull();
    expect(toDateTimeInputValue(parsed as Date)).toBe('2026-07-15T09:30');
  });

  it('rejects an empty or malformed value', () => {
    expect(parseDateTimeInputValue('')).toBeNull();
    expect(parseDateTimeInputValue('بكرة')).toBeNull();
    expect(parseDateTimeInputValue('2026-13-40T99:99')).toBeNull();
  });
});

describe('minutesUntil and countBuckets', () => {
  it('reports a negative distance for a passed due time', () => {
    expect(minutesUntil('2026-12-15T14:30:00.000Z', NOW)).toBe(-30);
  });

  it('returns null when there is no due time', () => {
    expect(minutesUntil(null, NOW)).toBeNull();
  });

  it('counts each bucket and skips completed rows', () => {
    const counts = countBuckets(
      [
        { due_at: '2026-12-15T10:00:00.000Z', completed_at: null },
        { due_at: '2026-12-15T18:00:00.000Z', completed_at: null },
        { due_at: '2026-12-17T09:00:00.000Z', completed_at: null },
        { due_at: '2026-12-14T09:00:00.000Z', completed_at: '2026-12-14T10:00:00.000Z' },
      ],
      NOW
    );
    expect(counts).toEqual({ overdue: 1, today: 1, upcoming: 1 });
  });
});
