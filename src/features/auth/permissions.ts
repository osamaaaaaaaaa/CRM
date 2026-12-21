/**
 * Who may write what. The two answers mirror the database, which is what actually refuses
 * a write: `private.can_write_business()` lets owner, admin, sales and support write the
 * business tables and stops a viewer, and the company settings are owner and admin only.
 * A screen asks the same question before it draws a button, so nobody fills a form that
 * will be refused at save.
 */
const WRITING_ROLES: readonly string[] = ['owner', 'admin', 'sales', 'support'];
const MANAGING_ROLES: readonly string[] = ['owner', 'admin'];
/**
 * A lead is the one record the marketing desk writes: it mirrors `private.can_write_lead()` in
 * the database, which is the same list plus `marketing`. Kept separate from WRITING_ROLES so a
 * button on a lead screen cannot leak onto a deal, an invoice or a company.
 */
const LEAD_WRITING_ROLES: readonly string[] = ['owner', 'admin', 'sales', 'support', 'marketing'];

/** Adding, editing or deleting a business record: leads, deals, activities, stock, visits. */
export function canWriteBusiness(role: string | null | undefined): boolean {
  return role != null && WRITING_ROLES.includes(role);
}

/** Adding, editing or importing a lead, including the marketing desk. */
export function canWriteLeads(role: string | null | undefined): boolean {
  return role != null && LEAD_WRITING_ROLES.includes(role);
}

/** The company's own settings, its team and its modules. */
export function canManageTenant(role: string | null | undefined): boolean {
  return role != null && MANAGING_ROLES.includes(role);
}

/** Read-only member: sees every record, changes none. */
export function isViewer(role: string | null | undefined): boolean {
  return role === 'viewer';
}
