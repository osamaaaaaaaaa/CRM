import { describe, expect, it } from 'vitest';
import { authorIndex, initialOf, resolveAuthor } from './authors';
import type { TeamMember } from '../team/types';

function member(overrides: Partial<TeamMember>): TeamMember {
  return {
    id: 'm1',
    tenant_id: 't1',
    user_id: 'u1',
    email: 'rep@example.com',
    display_name: null,
    role: 'sales',
    status: 'active',
    created_at: '2026-12-15T10:00:00+00:00',
    ...overrides,
  };
}

describe('authorIndex', () => {
  it('uses the display name when the membership has one', () => {
    const index = authorIndex([member({ user_id: 'u1', display_name: 'أحمد' })]);
    expect(index.get('u1')).toEqual({ name: 'أحمد', initial: 'أ' });
  });

  // Changed on purpose: a person is never shown by their address, so a member with no
  // name yet reads as the handle in front of the `@`.
  it('falls back to the handle of the email until somebody sets a name', () => {
    const index = authorIndex([member({ user_id: 'u1', display_name: null })]);
    expect(index.get('u1')?.name).toBe('rep');
    expect(index.get('u1')?.initial).toBe('R');
  });

  it('treats a blank display name as not set', () => {
    const index = authorIndex([member({ user_id: 'u1', display_name: '   ' })]);
    expect(index.get('u1')?.name).toBe('rep');
  });

  it('takes the account full name before the email handle', () => {
    const index = authorIndex([
      member({ user_id: 'u1', display_name: null, full_name: 'Osama Ahmed' }),
    ]);
    expect(index.get('u1')?.name).toBe('Osama Ahmed');
  });
});

describe('resolveAuthor', () => {
  it('signs an entry with the name of the member who wrote it', () => {
    const index = authorIndex([member({ user_id: 'u1', display_name: 'سارة' })]);
    expect(resolveAuthor(index, 'u1', 'عضو مش في الفريق')).toEqual({
      name: 'سارة',
      initial: 'س',
    });
  });

  it('names an author whose membership is gone instead of printing an id', () => {
    const index = authorIndex([]);
    expect(resolveAuthor(index, 'gone', 'عضو مش في الفريق')).toEqual({
      name: 'عضو مش في الفريق',
      initial: '؟',
    });
  });
});

describe('initialOf', () => {
  it('uppercases a latin letter and keeps an Arabic one as it is', () => {
    expect(initialOf('ahmed')).toBe('A');
    expect(initialOf('أحمد')).toBe('أ');
  });

  it('has a stand-in for an empty label', () => {
    expect(initialOf('   ')).toBe('؟');
  });
});
