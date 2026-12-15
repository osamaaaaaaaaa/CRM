/**
 * Which reminders are due right now, and which of those the user has already
 * been shown.
 *
 * The "already shown" marks live in `localStorage`, keyed per user and per
 * reminder due time: acknowledging a reminder, or moving it to a new time, makes
 * it notify again. Nothing here touches the database, so the feature needs no
 * schema of its own.
 */
export interface ReminderRow {
  id: string;
  subject: string;
  due_at: string | null;
  completed_at: string | null;
}

export const SEEN_STORAGE_PREFIX = 'rawafed.reminders.seen.';

/** Keeps the stored list from growing without bound in a long-lived browser. */
export const SEEN_LIMIT = 300;

/** One reminder, at one due time. Re-scheduling the same reminder is a new mark. */
export function reminderKey(row: { id: string; due_at: string | null }): string {
  return `${row.id}@${row.due_at ?? ''}`;
}

function dueTime(row: ReminderRow): number | null {
  if (!row.due_at) return null;
  const time = new Date(row.due_at).getTime();
  return Number.isNaN(time) ? null : time;
}

/** Open reminders whose due time has arrived, soonest first. */
export function dueReminders<T extends ReminderRow>(rows: readonly T[], now: Date): T[] {
  const nowTime = now.getTime();
  return rows
    .filter((row) => {
      if (row.completed_at) return false;
      const time = dueTime(row);
      return time !== null && time <= nowTime;
    })
    .sort((a, b) => (dueTime(a) ?? 0) - (dueTime(b) ?? 0));
}

export function unseenDue<T extends ReminderRow>(rows: readonly T[], seen: readonly string[]): T[] {
  const seenSet = new Set(seen);
  return rows.filter((row) => !seenSet.has(reminderKey(row)));
}

export function pruneSeen(seen: readonly string[], limit = SEEN_LIMIT): string[] {
  return seen.length <= limit ? [...seen] : seen.slice(seen.length - limit);
}

function storageKey(userKey: string): string {
  return `${SEEN_STORAGE_PREFIX}${userKey}`;
}

export function loadSeenKeys(storage: Storage | null, userKey: string): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(storageKey(userKey));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export function saveSeenKeys(
  storage: Storage | null,
  userKey: string,
  keys: readonly string[]
): void {
  if (!storage) return;
  try {
    storage.setItem(storageKey(userKey), JSON.stringify(pruneSeen(keys)));
  } catch {
    // A full or blocked storage only costs the badge count, never the reminder.
  }
}

/** Adds the given reminders to the user's seen list and returns the new list. */
export function markSeen(
  storage: Storage | null,
  userKey: string,
  keys: readonly string[]
): string[] {
  const current = loadSeenKeys(storage, userKey);
  const merged = pruneSeen([...current, ...keys.filter((key) => !current.includes(key))]);
  saveSeenKeys(storage, userKey, merged);
  return merged;
}
