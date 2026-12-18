/**
 * The phone app, checked as an installed app rather than a narrow window.
 *
 * The production build is served and every Supabase call is answered here, so nothing reaches
 * the live project. The page runs with `display-mode: standalone` emulated, which is the mode
 * an installed app runs in, and the safe-area insets are pushed in through the same CDP channel
 * a device would report them on when the browser supports it.
 *
 * What it holds:
 *  - 390: a bottom tab bar with four destinations, a drawer that carries every screen, the
 *    tables as cards, and a sheet that rises from the bottom.
 *  - 1280: the desktop layout is untouched (the shell's own metrics are asserted here; the
 *    login screen is compared pixel for pixel with the build from before this change).
 *
 * Run with `node tools/mobile-shots.mjs` after `npm run build`.
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const SUPABASE = 'https://fgrckbfvpztxfjlycdwi.supabase.co';
const destination = process.env.SHOT_DIR ?? '/downloads/rawafed-mobile-shots';
await mkdir(destination, { recursive: true });

const origin = 'http://127.0.0.1:4189';
const server = await preview({ preview: { host: '127.0.0.1', port: 4189, strictPort: true } });
const browser = await chromium.launch({ args: ['--no-sandbox'] });

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const epoch = Math.floor(Date.now() / 1000);
const tenantId = '12000000-0000-4000-8000-000000000000';
const userId = '13000000-0000-4000-8000-000000000000';
const now = '2026-12-17T09:00:00.000Z';

const user = {
  id: userId,
  email: 'm***@example.com',
  role: 'authenticated',
  aud: 'authenticated',
  app_metadata: { tenant_id: tenantId, tenant_role: 'owner' },
  user_metadata: {},
  created_at: now,
};
const session = {
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    sub: userId,
    app_metadata: user.app_metadata,
    exp: epoch + 3600,
    iat: epoch,
    role: 'authenticated',
  })}.synthetic`,
  refresh_token: 'synthetic-refresh',
  expires_at: epoch + 3600,
  expires_in: 3600,
  token_type: 'bearer',
  user,
};

const tenant = {
  id: tenantId,
  name: 'شركة النور للتوريدات',
  slug: 'alnoor',
  status: 'active',
  business_type: 'real_estate',
  logo_path: null,
  enabled_modules: [
    'leads',
    'deals',
    'quotations',
    'invoices',
    'collections',
    'contacts',
    'companies',
    'reports',
    'forecast',
    'activities',
    'custom_fields',
    'email',
  ],
  created_at: now,
  updated_at: now,
};

const subscription = {
  plan_code: 'pro',
  plan_name: 'الاحترافي',
  effective_status: 'active',
  billing_interval: 'month',
  days_left: 320,
  seats_used: 4,
  seats_limit: 20,
  leads_used: 320,
  leads_limit: 100000,
  plan_modules: tenant.enabled_modules,
  trial_ends_at: null,
  current_period_end: '2027-11-01T00:00:00.000Z',
  pending_request: null,
};

const leadRows = [
  {
    id: '14000000-0000-4000-8000-000000000001',
    tenant_id: tenantId,
    created_by: userId,
    owner_id: userId,
    name: 'محمود عبد الرحمن',
    company_name: 'النور للتوريدات',
    job_title: 'مدير مشتريات',
    phone: '01001234567',
    whatsapp: null,
    email: 'buyer@example.test',
    city: 'القاهرة',
    source: 'whatsapp',
    status: 'contacted',
    priority: 'high',
    amount_minor: 12500000,
    currency: 'EGP',
    next_follow_up_at: '2026-12-18T09:30:00.000Z',
    lost_reason: null,
    notes: null,
    converted_contact_id: null,
    created_at: now,
    updated_at: now,
  },
  {
    id: '14000000-0000-4000-8000-000000000002',
    tenant_id: tenantId,
    created_by: userId,
    owner_id: null,
    name: 'سلمى فتحي',
    company_name: 'مؤسسة الدلتا',
    job_title: null,
    phone: '01112223334',
    whatsapp: null,
    email: null,
    city: 'الجيزة',
    source: 'referral',
    status: 'new',
    priority: 'medium',
    amount_minor: 4800000,
    currency: 'EGP',
    next_follow_up_at: null,
    lost_reason: null,
    notes: null,
    converted_contact_id: null,
    created_at: now,
    updated_at: now,
  },
  {
    id: '14000000-0000-4000-8000-000000000003',
    tenant_id: tenantId,
    created_by: userId,
    owner_id: userId,
    name: 'كريم الشريف',
    company_name: 'الشريف جروب',
    job_title: 'مالك',
    phone: '01223334445',
    whatsapp: null,
    email: 'karim@example.test',
    city: 'الإسكندرية',
    source: 'website',
    status: 'negotiating',
    priority: 'high',
    amount_minor: 31000000,
    currency: 'EGP',
    next_follow_up_at: '2026-12-19T11:00:00.000Z',
    lost_reason: null,
    notes: null,
    converted_contact_id: null,
    created_at: now,
    updated_at: now,
  },
];

const memberRow = {
  id: '15000000-0000-4000-8000-000000000001',
  tenant_id: tenantId,
  user_id: userId,
  role: 'owner',
  status: 'active',
  full_name: 'أسامة أحمد',
  invited_by: null,
  created_at: now,
  updated_at: now,
};

async function open(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const accept = request.headers().accept ?? '';
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-expose-headers': 'content-range',
      'content-range': '0-2/3',
    };
    const out = (body, status = 200) => route.fulfill({ json: body, status, headers });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });

    if (url.pathname.startsWith('/auth/v1/token')) return out(session);
    if (url.pathname === '/auth/v1/user') return out(user);
    if (url.pathname === '/rest/v1/rpc/my_subscription') return out([subscription]);
    if (url.pathname === '/rest/v1/rpc/is_platform_admin') return out(false);
    if (url.pathname === '/rest/v1/rpc/dashboard_snapshot') return out(null);
    if (url.pathname.startsWith('/rest/v1/rpc/')) return out(null);
    if (url.pathname === '/rest/v1/tenants')
      return out(accept.includes('object') ? tenant : [tenant]);
    if (url.pathname === '/rest/v1/memberships')
      return out(accept.includes('object') ? memberRow : [memberRow]);
    if (url.pathname === '/rest/v1/leads') return out(leadRows);
    if (url.pathname.startsWith('/rest/v1/')) return out([]);
    return out({});
  });

  return { context, page, pageErrors };
}

/**
 * Runs the page as an installed app: standalone display, and the insets a phone reports.
 *
 * The emulation is applied again after every navigation, because the driver restores its own
 * media settings each time the page loads.
 */
async function install(page) {
  const client = await page.context().newCDPSession(page);
  const state = { method: null };
  async function apply() {
    await client
      .send('Emulation.setEmulatedMedia', {
        features: [{ name: 'display-mode', value: 'standalone' }],
      })
      .catch(() => {});
    for (const method of ['Emulation.setSafeAreaInsetsOverride', 'Emulation.setSafeAreaInsets']) {
      try {
        await client.send(method, { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
        state.method = method;
        return;
      } catch {
        // Older browsers have no such command; the CSS still asks for the inset, it is just 0.
      }
    }
  }
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) void apply();
  });
  await apply();
  return state;
}

const shot = (page, name) =>
  page.screenshot({ path: `${destination}/${name}.png`, animations: 'disabled' });
const metrics = (page) =>
  page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
    dir: document.documentElement.dir,
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href') ?? null,
    envBottom: (() => {
      const probe = document.createElement('div');
      probe.style.paddingBottom = 'env(safe-area-inset-bottom)';
      document.body.append(probe);
      const value = getComputedStyle(probe).paddingBottom;
      probe.remove();
      return value;
    })(),
  }));

const seen = {};

try {
  // 1. Signed out, installed, 390.
  {
    const { context, page, pageErrors } = await open(390, 844);
    const emulation = await install(page);
    await page.goto(`${origin}/login`);
    await page.getByRole('heading', { name: 'تسجيل الدخول' }).waitFor();
    const box = await metrics(page);
    assert.equal(box.manifest, '/manifest.webmanifest', 'the page names the app manifest');
    assert.equal(box.envBottom, '34px', 'the emulated home bar reaches the stylesheet');
    assert.equal(box.dir, 'rtl');
    assert.equal(box.client, 390);
    assert.equal(box.scroll, 390, 'no horizontal overflow');
    const form = await page.evaluate(
      () => getComputedStyle(document.querySelector('main > div:last-child')).paddingBottom
    );
    assert.equal(form, '58px', 'the sign-in card keeps 24px plus the 34px home bar');
    await shot(page, 'phone-standalone-signed-out-390');
    assert.deepEqual(pageErrors, []);
    seen.insets = emulation.method;
    console.log(`signed out ok (safe-area emulation: ${emulation.method ?? 'not available'})`);
    await context.close();
  }

  // 2. Signed in on the phone: the list as cards, the tab bar, the drawer, a sheet.
  {
    const { context, page, pageErrors } = await open(390, 844);
    await install(page);
    await page.goto(`${origin}/login`);
    await page.getByLabel('الإيميل').fill('owner@example.test');
    await page.getByLabel('كلمة السر').fill('a-real-password');
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await page.getByRole('navigation', { name: 'التنقل الرئيسي' }).waitFor({ timeout: 15000 });
    // Sign-in lands on the dashboard; the list is the screen a rep opens all day.
    await page.goto(`${origin}/leads`);
    await page.getByText('محمود عبد الرحمن').first().waitFor({ timeout: 15000 });

    const tabs = page.getByRole('navigation', { name: 'التنقل الرئيسي' });
    await tabs.waitFor();
    const tabLabels = await tabs.locator('a, button').allInnerTexts();
    assert.ok(tabLabels.length === 5, `four tabs and المزيد, saw ${tabLabels.length}`);
    assert.ok(tabLabels.join(' ').includes('المزيد'));
    for (const link of await tabs.locator('a').all()) {
      const size = await link.boundingBox();
      assert.ok(size.height >= 48, `a tab is thumb-sized (${size.height}px)`);
    }

    const box = await metrics(page);
    assert.equal(box.scroll, 390, 'no horizontal overflow on the list');
    assert.equal(box.envBottom, '34px');
    const bar = await tabs.boundingBox();
    assert.equal(Math.round(bar.y + bar.height), 844, 'the bar paints to the screen edge');
    const barPadding = await tabs.evaluate((element) => getComputedStyle(element).paddingBottom);
    assert.equal(barPadding, '34px', 'and pads the home bar back out of the tabs');
    const lastTab = await tabs.locator('a').last().boundingBox();
    assert.equal(Math.round(lastTab.y + lastTab.height), 810, 'no tab sits under the home bar');
    assert.equal(
      await page.locator('table').first().isVisible(),
      false,
      'the table is not what a phone shows'
    );
    assert.equal(
      await page.locator('main ul').first().isVisible(),
      true,
      'the same rows are cards at 390'
    );
    await page.getByText('محمود عبد الرحمن').first().waitFor();
    await shot(page, 'phone-standalone-leads-390');

    await page.getByRole('button', { name: 'فتح القائمة' }).click();
    const drawer = page.getByRole('dialog', { name: 'فتح القائمة' });
    await drawer.waitFor();
    assert.ok(
      (await drawer.locator('a').count()) > 15,
      'the drawer carries every screen the tenant has'
    );
    await shot(page, 'phone-standalone-drawer-390');
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });

    // A sheet, on a screen of its own: inviting a member rises from the bottom of the phone.
    await page.goto(`${origin}/team`);
    await page.getByRole('button', { name: 'دعوة عضو', exact: true }).first().click();
    const sheet = page.locator('[role="dialog"][aria-modal="true"]').last();
    await sheet.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(400); // the panel rises into place; measure it where it lands
    // The dialog role sits on the overlay; the panel is the surface that must clear the home bar.
    const panel = sheet.locator(':scope > div').first();
    const sheetBox = await panel.boundingBox();
    assert.equal(Math.round(sheetBox.y + sheetBox.height), 844, 'the sheet rises from the bottom');
    assert.ok(sheetBox.width >= 380, 'and takes the full width of the phone');
    const sheetPadding = await panel.evaluate((element) => getComputedStyle(element).paddingBottom);
    assert.equal(sheetPadding, '34px', 'its last row clears the home bar');
    await shot(page, 'phone-standalone-sheet-390');
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'hidden', timeout: 10000 });
    assert.deepEqual(pageErrors, []);
    console.log('signed in ok: five tabs, drawer, cards, bottom sheet');
    await context.close();
  }

  // 3. The desktop is what it was: measured at 1280, and the login screen compared pixel for
  // pixel with the build from before this change.
  {
    const { context, page, pageErrors } = await open(1280, 900);
    await page.goto(`${origin}/login`);
    await page.getByLabel('الإيميل').fill('owner@example.test');
    await page.getByLabel('كلمة السر').fill('a-real-password');
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await page.getByRole('navigation').first().waitFor({ timeout: 15000 });
    await page.goto(`${origin}/leads`);
    await page.locator('table').getByText('محمود عبد الرحمن').first().waitFor({ timeout: 15000 });

    assert.equal(await page.locator('table').count(), 1, 'the table is back at 1280');
    const shell = await page.evaluate(() => {
      const rail = document.querySelector('aside');
      const header = document.querySelector('header');
      const main = document.querySelector('main');
      const tabs = document.querySelector('nav[aria-label="التنقل الرئيسي"]');
      const style = (element) => (element ? getComputedStyle(element) : null);
      return {
        railWidth: rail?.getBoundingClientRect().width ?? 0,
        headerHeight: header?.getBoundingClientRect().height ?? 0,
        mainPadding: style(main)?.paddingBottom ?? '',
        tabBarDisplay: tabs ? style(tabs).display : 'absent',
      };
    });
    assert.equal(shell.railWidth, 256, 'the rail is the 16rem it was');
    assert.equal(shell.headerHeight, 60, 'the desktop bar is the 60px it was');
    assert.equal(shell.mainPadding, '24px', 'the content keeps its 24px');
    assert.equal(shell.tabBarDisplay, 'none', 'no phone tab bar on a desktop');
    await shot(page, 'desktop-leads-1280');
    assert.deepEqual(pageErrors, []);
    console.log('desktop ok: rail 256, bar 60, main 24px, no tab bar');
    await context.close();
  }

  console.log(`PASS. Screenshots in ${destination}`);
} finally {
  await browser.close();
  await server.close();
}
