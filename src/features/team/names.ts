/**
 * How a person is named in the app.
 *
 * One order, everywhere: the name set on the membership, then the full name on the
 * person's own account, then the local part of their address. The address itself is
 * never printed where a person is shown, so a member who has not set a name yet reads
 * as `rep`, not `rep@example.com`.
 */
export interface PersonNameFields {
  display_name?: string | null;
  full_name?: string | null;
  email?: string | null;
}

/** `rep@example.com` → `rep`. Anything without an `@` is already a handle. */
export function emailLocalPart(email: string | null | undefined): string {
  const trimmed = (email ?? '').trim();
  if (!trimmed) return '';
  const at = trimmed.indexOf('@');
  if (at < 1) return trimmed;
  return trimmed.slice(0, at).trim();
}

/**
 * The name to print for one person. `fallback` is what a caller shows when there is
 * nothing to name them with at all, such as a member whose row is gone.
 */
export function personName(person: PersonNameFields | null | undefined, fallback = ''): string {
  if (!person) return fallback;
  const display = (person.display_name ?? '').trim();
  if (display) return display;
  const full = (person.full_name ?? '').trim();
  if (full) return full;
  return emailLocalPart(person.email) || fallback;
}

/** `user_id` → name, for the lists and pickers that only hold an id. */
export function nameIndex(
  people: ReadonlyArray<PersonNameFields & { user_id: string }>
): Map<string, string> {
  const index = new Map<string, string>();
  for (const person of people) {
    const name = personName(person);
    if (name) index.set(person.user_id, name);
  }
  return index;
}
