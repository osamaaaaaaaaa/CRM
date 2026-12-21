/**
 * Who sees which door.
 *
 * One map, one place. The navigation is the only thing this decides: a route that is not in a
 * role's list is not drawn in the rail, in the phone drawer or in the phone tab bar. It is not a
 * permission — the database still lets every member of the tenant read every record, and this
 * map does not change that. Hiding a door is not locking it, and the day the tenant wants a
 * rep to read only his own rows, that is a policy in Postgres, not a line here.
 *
 * The routes are written out, not derived, because the list is a product decision that someone
 * has to be able to read and argue with. A screen added to the shell without a line here is
 * invisible to everyone except the owner, and `roles.test.ts` fails on it, which is the point:
 * a new screen should be a decision about who needs it, made on purpose.
 */

/** Every destination the shell can draw, in the order the rail draws them. */
export const NAV_ROUTES = [
  // الرئيسية
  '/today',
  '/overview',
  '/reports',
  '/forecast',
  // المبيعات
  '/leads',
  '/leads/dormant',
  '/deals',
  '/quotations',
  '/invoices',
  '/collections',
  '/commissions',
  '/approvals',
  '/alerts',
  '/automation',
  '/reminders',
  '/activities',
  '/calls',
  // المخزون والمشتريات
  '/inventory',
  '/purchase-orders',
  // قاعدة العملاء
  '/contacts',
  '/companies',
  // العقارات
  '/projects',
  '/units',
  '/reservations',
  '/brokers',
  '/visits',
  // الإدارة
  '/team',
  '/team/performance',
  '/settings/fields',
  '/settings/distribution',
  '/settings/mail',
  '/settings/reports',
  '/settings/integrations',
  '/settings/portals',
  '/accounting',
  '/activity-log',
  '/settings/subscription',
  '/settings',
] as const;

export type NavRoute = (typeof NAV_ROUTES)[number];

/** The roles the database knows. `support` and `viewer` are not in the brief, so they keep today's menu. */
export type AppRole = 'owner' | 'admin' | 'sales' | 'support' | 'viewer' | 'marketing';

/**
 * The company's own profile, its plan and its credentials. The manager runs the work; these
 * three are the owner's alone. Everything else in the shell stays with the manager.
 */
const OWNER_ONLY_SETTINGS: readonly NavRoute[] = [
  '/settings',
  '/settings/subscription',
  '/settings/integrations',
];

/**
 * المالك: everything, in the rail's order.
 */
const OWNER: readonly NavRoute[] = NAV_ROUTES;

/**
 * المدير: everything except the company profile, its plan and its credentials.
 */
const MANAGER: readonly NavRoute[] = NAV_ROUTES.filter(
  (route) => !OWNER_ONLY_SETTINGS.includes(route)
);

/**
 * السيلز: the day first, then his own work. No company settings, no team, no inventory, no
 * projects and units, no forecast, and none of the desks that read other people's numbers
 * (collections, alerts, the audit log).
 *
 * Two of these are not obvious and are here on purpose:
 *   * `/settings/mail` — the mail panel is opened from the record screens, and a rep without
 *     this route has no way to connect his own mailbox: his email dead-ends on the first send.
 *   * `/approvals` — the «اطلب موافقة» button is on every screen for every role, so the screen
 *     that answers the request has to be reachable by the person who made it.
 */
const SALES: readonly NavRoute[] = [
  '/today',
  '/leads',
  '/deals',
  '/contacts',
  '/activities',
  '/reminders',
  '/quotations',
  '/invoices',
  '/commissions',
  '/reports',
  '/approvals',
  '/settings/mail',
];

/**
 * الماركتنج: the entry side of the funnel and nothing past it. He enters leads, imports them,
 * names their source, and reads how each source converts. No deal, no invoice, no collection,
 * no commission — and no `/leads/dormant`, which is the rep's follow-up queue, not the
 * marketer's.
 */
const MARKETING: readonly NavRoute[] = ['/today', '/leads', '/reports'];

/**
 * The map. A role that is not in it — a null claim while the token refreshes, or a role this
 * build has never heard of — sees the whole rail, exactly as every member did before this map
 * existed. Losing a menu is worse than drawing one too many: a hidden screen looks like a
 * broken app, and the database is what actually refuses the work.
 */
export const ROLE_NAV: Record<AppRole, readonly NavRoute[]> = {
  owner: OWNER,
  admin: MANAGER,
  sales: SALES,
  support: OWNER,
  viewer: OWNER,
  marketing: MARKETING,
};

export function navRoutesFor(role: string | null | undefined): readonly NavRoute[] {
  if (!role) return OWNER;
  return ROLE_NAV[role as AppRole] ?? OWNER;
}

/** The routes one role may open, as a set the shell can ask in a filter. */
export function navRouteSetFor(role: string | null | undefined): ReadonlySet<string> {
  return new Set<string>(navRoutesFor(role));
}
