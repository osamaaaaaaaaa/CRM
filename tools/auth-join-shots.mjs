/**
 * The two defects fixed in this slice, checked on the built app in a real browser.
 *
 * The bundle under test is `dist/`, built from this tree with the live project's URL and
 * publishable key, so the app takes the same code path as production. Nothing reaches the
 * network: every Supabase call is answered here, and the two answers that matter are the auth
 * server refusing a password and the invite preview finding no invitation.
 *
 * Run after `vite build`: `node tools/auth-join-shots.mjs`
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const destination = process.env.SHOT_DIR ?? '/downloads/rawafed-auth-join-shots';
const SUPABASE = 'https://fgrckbfvpztxfjlycdwi.supabase.co';

const WRONG_CREDENTIALS = 'الإيميل أو كلمة السر غلط. راجعهم وجرّب تاني.';
const UNREACHABLE = 'النت واقف عندك أو ضعيف. اتأكد من الاتصال وجرّب تاني.';
const INVALID_LINK = 'اللينك مش صحيح. اطلب من صاحب الشركة لينك جديد.';
const LOADING_LINE = 'حصلت مشكلة في التحميل. جرّب تاني.';
const INVITE_LOADING = 'بنجهّز الدعوة...';
const JOINING = 'بندخّلك على الشركة...';
const SIGN_IN = 'تسجيل الدخول';
const SIGN_UP = 'أعمل حساب جديد';
const INVALID_TOKEN = '9f3b7d2e-6c41-4a58-9b0e-2d7c5a1f8e34';

await mkdir(destination, { recursive: true });

const server = await preview({ preview: { host: '127.0.0.1', port: 4188, strictPort: true } });
const origin = 'http://127.0.0.1:4188';
const browser = await chromium.launch({ args: ['--no-sandbox'] });

/** One page with every Supabase call answered from here. `auth` picks what the server says. */
async function open(width, { auth = 'ok', invite = 'none' } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: width > 500 ? 900 : 860 },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-expose-headers': 'content-range',
    };
    const out = (body, status = 200) => route.fulfill({ json: body, status, headers });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });

    if (url.pathname.startsWith('/auth/v1/token')) {
      if (auth === 'offline') return route.abort('failed');
      if (auth === 'refused') {
        return out(
          {
            code: 400,
            error_code: 'invalid_credentials',
            msg: 'Invalid login credentials',
            message: 'Invalid login credentials',
            error: 'invalid_grant',
            error_description: 'Invalid login credentials',
          },
          400
        );
      }
      return out({ access_token: 'synthetic', token_type: 'bearer', expires_in: 3600 });
    }
    if (url.pathname === '/rest/v1/rpc/team_invite_preview') {
      if (invite === 'valid') {
        return out([
          {
            tenant_name: 'شركة النور للتوريدات',
            email_hint: 'm***@example.com',
            role: 'sales',
            expired: false,
          },
        ]);
      }
      // A token no invitation carries: the function returns no row.
      return out([]);
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return out(null);
    if (url.pathname.startsWith('/rest/v1/')) return out([]);
    if (url.pathname.startsWith('/auth/v1/')) return out({});
    return out({});
  });

  return { context, page, pageErrors, consoleErrors };
}

const box = async (page) =>
  page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    dir: document.documentElement.dir,
  }));
const shot = (page, name) =>
  page.screenshot({ path: `${destination}/${name}.png`, animations: 'disabled' });

const seen = {};

async function wrongPassword(width) {
  const { context, page, pageErrors } = await open(width, { auth: 'refused' });
  await page.goto(`${origin}/login`);
  await page.getByLabel('الإيميل').fill('owner@example.test');
  await page.getByLabel('كلمة السر').fill('not-the-password');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await page.getByText(WRONG_CREDENTIALS, { exact: true }).waitFor({ timeout: 10000 });
  assert.equal(await page.getByText(LOADING_LINE, { exact: true }).count(), 0);
  assert.equal(await page.getByText(/invalid_credentials/i).count(), 0);
  assert.equal(await page.getByText(/Invalid login credentials/i).count(), 0);
  const geometry = await box(page);
  assert.equal(geometry.dir, 'rtl');
  assert.equal(geometry.width, width);
  assert.equal(geometry.scrollWidth, width, 'no horizontal overflow');
  await shot(page, `login-wrong-password-${width}`);
  seen[`wrongPassword${width}`] = await page.locator('p.text-rose-600').first().innerText();
  assert.deepEqual(pageErrors, []);
  await context.close();
}

async function offline(width) {
  const { context, page, pageErrors } = await open(width, { auth: 'offline' });
  await page.goto(`${origin}/login`);
  await page.getByLabel('الإيميل').fill('owner@example.test');
  await page.getByLabel('كلمة السر').fill('not-the-password');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await page.getByText(UNREACHABLE, { exact: true }).waitFor({ timeout: 10000 });
  assert.equal(await page.getByText(WRONG_CREDENTIALS, { exact: true }).count(), 0);
  assert.equal(await page.getByText(LOADING_LINE, { exact: true }).count(), 0);
  const geometry = await box(page);
  assert.equal(geometry.dir, 'rtl');
  assert.equal(geometry.scrollWidth, width);
  await shot(page, `login-offline-${width}`);
  seen[`offline${width}`] = await page.locator('p.text-rose-600').first().innerText();
  assert.deepEqual(pageErrors, []);
  await context.close();
}

async function invalidJoin(width) {
  const { context, page, pageErrors } = await open(width, { invite: 'none' });
  await page.goto(`${origin}/join/${INVALID_TOKEN}`);
  await page.getByText(INVALID_LINK, { exact: true }).waitFor({ timeout: 10000 });
  // It stopped: no spinner, no joining line, and no way in that could not work.
  await page.waitForTimeout(1500);
  assert.equal(await page.getByText(INVITE_LOADING, { exact: true }).count(), 0);
  assert.equal(await page.getByText(JOINING, { exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: SIGN_IN, exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: SIGN_UP, exact: true }).count(), 0);
  const geometry = await box(page);
  assert.equal(geometry.dir, 'rtl');
  assert.equal(geometry.width, width);
  assert.equal(geometry.scrollWidth, width, 'no horizontal overflow');
  await shot(page, `join-invalid-token-${width}`);
  seen[`invalidJoin${width}`] = await page.locator('main').innerText();
  assert.deepEqual(pageErrors, []);
  await context.close();
}

async function validJoin(width) {
  const { context, page, pageErrors } = await open(width, { invite: 'valid' });
  await page.goto(`${origin}/join/6f1c2d84-3a4b-4c9d-8e21-7b5a0f9c1d23`);
  await page.getByText(/شركة النور للتوريدات/).waitFor({ timeout: 10000 });
  assert.equal(await page.getByText(INVALID_LINK, { exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: SIGN_IN, exact: true }).count(), 1);
  assert.equal(await page.getByRole('button', { name: SIGN_UP, exact: true }).count(), 1);
  await shot(page, `join-valid-invite-${width}`);
  seen[`validJoin${width}`] = await page.locator('main').innerText();
  assert.deepEqual(pageErrors, []);
  await context.close();
}

try {
  for (const width of [390, 1280]) {
    await wrongPassword(width);
    await invalidJoin(width);
  }
  await offline(390);
  await validJoin(390);

  console.log('PASS on the built app, RTL, no horizontal overflow at 390 and 1280.');
  for (const [name, text] of Object.entries(seen)) {
    console.log(`\n[${name}]\n${text.replace(/\n+/g, ' | ')}`);
  }
  console.log(`\nScreenshots: ${destination}`);
} finally {
  await browser.close();
  await server.close();
}
