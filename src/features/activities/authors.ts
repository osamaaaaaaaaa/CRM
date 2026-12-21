import { personName } from '../team/names';
import type { TeamMember } from '../team/types';
import { t } from '../../i18n';

/** Who a timeline entry is signed by: the name, and the letter in the small avatar. */
export interface Author {
  name: string;
  initial: string;
}

export function initialOf(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return t.common.unknownInitial;
  const first = Array.from(trimmed)[0] ?? t.common.unknownInitial;
  return first.toUpperCase();
}

/**
 * `user_id` → author, from the tenant's own member list. The name is the one the app
 * prints for a person everywhere: the membership's display name, then the account's
 * full name, then the handle from their address. The address itself never shows.
 */
export function authorIndex(members: TeamMember[]): Map<string, Author> {
  const index = new Map<string, Author>();
  for (const member of members) {
    const name = personName(member);
    if (!name) continue;
    index.set(member.user_id, { name, initial: initialOf(name) });
  }
  return index;
}

/**
 * The author of an activity. `created_by` is an auth user, and the row outlives a
 * membership that was removed, so an unknown id falls back to a neutral label instead of
 * printing a uuid.
 */
export function resolveAuthor(
  index: Map<string, Author>,
  userId: string | null | undefined,
  unknownLabel: string
): Author {
  if (userId) {
    const known = index.get(userId);
    if (known) return known;
  }
  return { name: unknownLabel, initial: t.common.unknownInitial };
}
