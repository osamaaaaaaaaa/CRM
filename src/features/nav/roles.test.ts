import { describe, expect, it } from 'vitest';
import shellSource from '../../components/layout/AppShell.tsx?raw';
import { NAV_ROUTES, ROLE_NAV, navRouteSetFor, navRoutesFor, type AppRole } from './roles';

const ROLES: AppRole[] = ['owner', 'admin', 'sales', 'support', 'viewer', 'marketing'];
/** The same routes, widened to `string` so a test can ask about one without narrowing it first. */
const ALL: readonly string[] = NAV_ROUTES;

describe('the role map', () => {
  it('starts every role on النهاردة', () => {
    for (const role of ROLES) {
      expect(ROLE_NAV[role][0], role).toBe('/today');
    }
  });

  it('draws only routes the shell knows', () => {
    for (const role of ROLES) {
      for (const route of ROLE_NAV[role]) {
        expect(ALL, `${role} -> ${route}`).toContain(route);
      }
    }
  });

  it('gives the owner every screen, once', () => {
    expect(ROLE_NAV.owner).toHaveLength(NAV_ROUTES.length);
    expect(new Set(ROLE_NAV.owner).size).toBe(NAV_ROUTES.length);
  });

  it('takes only the company profile, its plan and its credentials from the manager', () => {
    const missing = NAV_ROUTES.filter((route) => !ROLE_NAV.admin.includes(route));
    expect(missing.sort()).toEqual(
      ['/settings', '/settings/integrations', '/settings/subscription'].sort()
    );
  });

  it('keeps a rep on his own work, with the doors he actually needs', () => {
    const sales = new Set<string>(ROLE_NAV.sales);
    // His own things.
    for (const route of [
      '/today',
      '/leads',
      '/deals',
      '/contacts',
      '/activities',
      '/quotations',
      '/invoices',
      '/commissions',
      '/reports',
    ]) {
      expect(sales.has(route), route).toBe(true);
    }
    // The mail panel, or his email dead-ends on the first send.
    expect(sales.has('/settings/mail')).toBe(true);
    // The screen that answers «اطلب موافقة», a button open to every role.
    expect(sales.has('/approvals')).toBe(true);
    // Other people's work.
    for (const route of [
      '/team',
      '/team/performance',
      '/settings',
      '/settings/subscription',
      '/settings/integrations',
      '/settings/fields',
      '/settings/distribution',
      '/accounting',
      '/activity-log',
      '/collections',
      '/alerts',
      '/inventory',
      '/purchase-orders',
      '/projects',
      '/units',
      '/reservations',
      '/brokers',
      '/visits',
      '/forecast',
    ]) {
      expect(sales.has(route), route).toBe(false);
    }
  });

  it('gives the marketing desk the entry side and nothing past it', () => {
    expect([...ROLE_NAV.marketing].sort()).toEqual(['/leads', '/reports', '/today'].sort());
    const marketing: readonly string[] = ROLE_NAV.marketing;
    for (const route of ['/deals', '/invoices', '/collections', '/commissions', '/leads/dormant']) {
      expect(marketing, route).not.toContain(route);
    }
  });

  it('leaves the two roles nobody specified on the menu they have today', () => {
    expect(ROLE_NAV.support).toEqual(NAV_ROUTES);
    expect(ROLE_NAV.viewer).toEqual(NAV_ROUTES);
  });

  it('draws the whole rail for a role it does not know', () => {
    expect(navRoutesFor(null)).toEqual(NAV_ROUTES);
    expect(navRoutesFor('owner')).toEqual(NAV_ROUTES);
    expect(navRoutesFor('a-role-from-the-future')).toEqual(NAV_ROUTES);
    expect(navRouteSetFor('marketing').has('/deals')).toBe(false);
  });

  /**
   * The shell and this map have to agree. A screen added to `AppShell.tsx` and not to the map is
   * a screen only the owner can reach, and nothing else would ever say so.
   */
  it('covers every destination the shell draws', () => {
    // Only the nav array, not the quick-add links that share the same object shape.
    const start = shellSource.indexOf('const allNavGroups: NavGroup[] = [');
    const end = shellSource.indexOf('\n  ];', start);
    expect(start, 'allNavGroups is still one array literal').toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const inShell = [...shellSource.slice(start, end).matchAll(/to: '([^']+)'/g)].map(
      (match) => match[1]
    );
    expect(inShell).toHaveLength(NAV_ROUTES.length);
    expect([...inShell].sort()).toEqual([...NAV_ROUTES].sort());
  });
});
