import type { HoldStatus, UnitHold } from './types';

export type HoldBucket = 'active' | 'ending' | 'finished';

/** A hold is still a hold only while it is active and its expiry is in the future. */
export function holdBucket(hold: UnitHold, now: Date): HoldBucket {
  if (hold.status !== 'active') return 'finished';
  const expires = new Date(hold.expires_at).getTime();
  if (Number.isNaN(expires) || expires <= now.getTime()) return 'finished';
  if (expires - now.getTime() <= 6 * 3600_000) return 'ending';
  return 'active';
}

/** Whole hours left, rounded up, for the "باقي ٣ ساعات" line. */
export function hoursLeft(expiresAt: string, now: Date): number {
  const expires = new Date(expiresAt).getTime();
  if (Number.isNaN(expires)) return 0;
  return Math.max(0, Math.ceil((expires - now.getTime()) / 3600_000));
}

/**
 * Arabic counts change the noun: one, two, a few (3-10) and many (11+) each take a different
 * form, so the countdown picks the form instead of gluing a number to one word.
 */
export function arabicCountForm(count: number): 'one' | 'two' | 'few' | 'many' {
  if (count === 1) return 'one';
  if (count === 2) return 'two';
  if (count >= 3 && count <= 10) return 'few';
  return 'many';
}

export function remainingLabel(
  expiresAt: string,
  now: Date
): { value: number; unit: 'hours' | 'days' } {
  const hours = hoursLeft(expiresAt, now);
  if (hours >= 48 && hours % 24 === 0) return { value: hours / 24, unit: 'days' };
  return { value: hours, unit: 'hours' };
}

export function statusLabelKey(
  status: HoldStatus
): 'holdActive' | 'holdReleased' | 'holdExpired' | 'holdConverted' {
  switch (status) {
    case 'released':
      return 'holdReleased';
    case 'expired':
      return 'holdExpired';
    case 'converted':
      return 'holdConverted';
    default:
      return 'holdActive';
  }
}
