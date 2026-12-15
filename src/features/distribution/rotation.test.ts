import { describe, expect, it } from 'vitest';
import { nextInRotation, orderedRotation, rotationQueue } from './rotation';
import type { RotationMember } from './types';

function member(userId: string, position: number, email = `${userId}@example.com`): RotationMember {
  return { user_id: userId, email, role: 'sales', rotation_position: position };
}

const MEMBERS = [member('b', 2), member('a', 1), member('c', 3)];

describe('orderedRotation', () => {
  it('orders by the position the database assigned', () => {
    expect(orderedRotation(MEMBERS).map((row) => row.user_id)).toEqual(['a', 'b', 'c']);
  });

  it('does not mutate the input', () => {
    const input = MEMBERS.slice();
    orderedRotation(input);
    expect(input.map((row) => row.user_id)).toEqual(['b', 'a', 'c']);
  });
});

describe('nextInRotation', () => {
  it('starts at the first member when nobody was assigned yet', () => {
    expect(nextInRotation(MEMBERS, null)?.user_id).toBe('a');
  });

  it('moves to the member after the last one assigned', () => {
    expect(nextInRotation(MEMBERS, 'a')?.user_id).toBe('b');
    expect(nextInRotation(MEMBERS, 'b')?.user_id).toBe('c');
  });

  it('wraps to the first member after the last one', () => {
    expect(nextInRotation(MEMBERS, 'c')?.user_id).toBe('a');
  });

  it('starts over when the last assigned member is no longer in the rotation', () => {
    expect(nextInRotation(MEMBERS, 'gone')?.user_id).toBe('a');
  });

  it('returns null when nobody is eligible', () => {
    expect(nextInRotation([], null)).toBeNull();
  });
});

describe('rotationQueue', () => {
  it('reads like the queue: whoever is next comes first', () => {
    expect(rotationQueue(MEMBERS, 'b').map((row) => row.user_id)).toEqual(['c', 'a', 'b']);
    expect(rotationQueue(MEMBERS, null).map((row) => row.user_id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps everyone exactly once', () => {
    const queue = rotationQueue(MEMBERS, 'a');
    expect(queue).toHaveLength(3);
    expect(new Set(queue.map((row) => row.user_id)).size).toBe(3);
  });
});
