import { describe, expect, it } from 'vitest';
import {
  SEEN_LIMIT,
  SEEN_STORAGE_PREFIX,
  dueReminders,
  loadSeenKeys,
  markSeen,
  pruneSeen,
  reminderKey,
  saveSeenKeys,
  unseenDue,
} from './notifications';

const NOW = new Date('2026-12-15T15:00:00.000Z');

/** Minimal in-memory Storage so the tests never depend on jsdom globals. */
function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function row(id: string, dueAt: string | null, completedAt: string | null = null) {
  return { id, subject: `تذكير ${id}`, due_at: dueAt, completed_at: completedAt };
}

describe('reminderKey', () => {
  it('changes when the same reminder is moved to a new time', () => {
    expect(reminderKey({ id: 'a', due_at: '2026-12-15T15:00:00.000Z' })).not.toBe(
      reminderKey({ id: 'a', due_at: '2026-12-16T15:00:00.000Z' })
    );
  });

  it('is stable for the same reminder and time', () => {
    expect(reminderKey({ id: 'a', due_at: '2026-12-15T15:00:00.000Z' })).toBe(
      reminderKey({ id: 'a', due_at: '2026-12-15T15:00:00.000Z' })
    );
  });
});

describe('dueReminders', () => {
  it('keeps only reminders whose time has arrived, soonest first', () => {
    const due = dueReminders(
      [
        row('later-today', '2026-12-15T18:00:00.000Z'),
        row('yesterday', '2026-12-14T09:00:00.000Z'),
        row('an-hour-ago', '2026-12-15T14:00:00.000Z'),
      ],
      NOW
    );
    expect(due.map((item) => item.id)).toEqual(['yesterday', 'an-hour-ago']);
  });

  it('includes a reminder due exactly now', () => {
    expect(dueReminders([row('now', NOW.toISOString())], NOW)).toHaveLength(1);
  });

  it('skips completed reminders and rows without a due time', () => {
    const due = dueReminders(
      [
        row('done', '2026-12-15T09:00:00.000Z', '2026-12-15T10:00:00.000Z'),
        row('undated', null),
        row('broken', 'nonsense'),
      ],
      NOW
    );
    expect(due).toHaveLength(0);
  });
});

describe('unseenDue', () => {
  it('drops reminders the user has already been shown', () => {
    const rows = [row('a', '2026-12-15T14:00:00.000Z'), row('b', '2026-12-15T13:00:00.000Z')];
    const seen = [reminderKey(rows[0]!)];
    expect(unseenDue(rows, seen).map((item) => item.id)).toEqual(['b']);
  });

  it('shows a reminder again once it was moved to a new time', () => {
    const seen = [reminderKey({ id: 'a', due_at: '2026-12-15T14:00:00.000Z' })];
    const rows = [row('a', '2026-12-15T14:30:00.000Z')];
    expect(unseenDue(rows, seen)).toHaveLength(1);
  });
});

describe('seen storage', () => {
  it('round-trips keys per user', () => {
    const storage = fakeStorage();
    saveSeenKeys(storage, 'user-1', ['k1', 'k2']);
    expect(loadSeenKeys(storage, 'user-1')).toEqual(['k1', 'k2']);
    expect(loadSeenKeys(storage, 'user-2')).toEqual([]);
  });

  it('writes under the namespaced key', () => {
    const storage = fakeStorage();
    saveSeenKeys(storage, 'user-1', ['k1']);
    expect(storage.getItem(`${SEEN_STORAGE_PREFIX}user-1`)).toBe('["k1"]');
  });

  it('survives a corrupt or non-array value', () => {
    const storage = fakeStorage();
    storage.setItem(`${SEEN_STORAGE_PREFIX}user-1`, '{not json');
    expect(loadSeenKeys(storage, 'user-1')).toEqual([]);
    storage.setItem(`${SEEN_STORAGE_PREFIX}user-1`, '{"a":1}');
    expect(loadSeenKeys(storage, 'user-1')).toEqual([]);
  });

  it('ignores non-string entries inside an array', () => {
    const storage = fakeStorage();
    storage.setItem(`${SEEN_STORAGE_PREFIX}user-1`, '["k1",3,null,"k2"]');
    expect(loadSeenKeys(storage, 'user-1')).toEqual(['k1', 'k2']);
  });

  it('works with no storage at all', () => {
    expect(loadSeenKeys(null, 'user-1')).toEqual([]);
    expect(() => saveSeenKeys(null, 'user-1', ['k1'])).not.toThrow();
  });

  it('adds keys without duplicating them', () => {
    const storage = fakeStorage();
    markSeen(storage, 'user-1', ['k1']);
    const merged = markSeen(storage, 'user-1', ['k1', 'k2']);
    expect(merged).toEqual(['k1', 'k2']);
  });
});

describe('pruneSeen', () => {
  it('keeps the newest marks when the list is over the limit', () => {
    const many = Array.from({ length: SEEN_LIMIT + 5 }, (_, index) => `k${index}`);
    const pruned = pruneSeen(many);
    expect(pruned).toHaveLength(SEEN_LIMIT);
    expect(pruned[pruned.length - 1]).toBe(`k${SEEN_LIMIT + 4}`);
    expect(pruned[0]).toBe('k5');
  });

  it('leaves a short list untouched', () => {
    expect(pruneSeen(['a', 'b'])).toEqual(['a', 'b']);
  });
});
