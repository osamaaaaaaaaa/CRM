/**
 * Who may add a follow-up note. It mirrors `private.can_write_business()` in the
 * database, which is what actually refuses the insert: the viewer reads the log and
 * gets no box to type in, so the screen and the database agree.
 */
const WRITING_ROLES: readonly string[] = ['owner', 'admin', 'sales', 'support'];

export function canWriteFollowUp(role: string | null | undefined): boolean {
  return role != null && WRITING_ROLES.includes(role);
}
