/**
 * Stage 1 verification: the money and trust blockers.
 *
 * Runs against a local preview of the built app, which talks to the same Supabase project
 * production talks to, signed in as the QA owner. Two of the shots are taken with the tenant's
 * module list rewritten in the browser (property modules removed, business type trading), so the
 * trading-company case can be seen without changing the tenant's saved settings.
 *
 * Usage: node verify-stage1.mjs
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = '/downloads/stage1-shots';
mkdirSync(OUT, { recursive: true });

const ACCOUNT = { email: 'crmtest1797339774064@example.com', password: 'TestPass123!' };
const DRAFT = 'fd4cfac7-3b38-4d1e-a7cd-bc126dbb4c83'; // INV-2026-0030, 25,000.00 EGP
const SENT = 'f85ec02c-e663-44c7-9693-af100a81b6ec'; // INV-2026-0027
const PROPERTY = ['projects', 'units', 'reservations', 'brokers', 'visits'];

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: '/tmp/work/src',
  stdio: 'ignore',
});

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(BASE);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('preview server did not start');
}

const browser = await chromium.launch();
const errors = [];

async function signIn(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[type="email"]', ACCOUNT.email);
  await page.fill('input[type="password"]', ACCOUNT.password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
  await page.waitForTimeout(2000);
}

async function settle(page, text) {
  await page
    .waitForFunction(
      (needle) => {
        const main = document.querySelector('main');
        if (!main) return false;
        const body = main.innerText ?? '';
        return body.length > 60 && !body.includes('جاري التحميل');
      },
      text ?? '',
      { timeout: 25000 }
    )
    .catch(() => {});
  await page.waitForTimeout(1200);
}

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

try {
  await waitForServer();

  // ---------- the owner, real production data ----------
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 200)));
  await signIn(page);

  for (const [width, height, label] of [
    [1440, 900, '1440'],
    [390, 844, '390'],
  ]) {
    await page.setViewportSize({ width, height });

    // (a) a draft invoice: one action that issues and collects, and a line that says why
    await page.goto(`${BASE}/invoices/${DRAFT}`, { waitUntil: 'domcontentloaded' });
    await settle(page);

    // A previous run may have left this invoice issued; put it back to draft first.
    const backFirst = page.getByRole('button', { name: 'رجوع لمسودة' });
    if (await backFirst.count()) {
      await backFirst.click();
      await page.waitForTimeout(2000);
    }
    await shot(page, `a-draft-${label}`);

    // the action itself, on the 1440 pass only: it writes, so it runs once
    if (label === '1440') {
      await page.getByRole('button', { name: 'إصدار وتحصيل' }).click();
      await page.waitForTimeout(2500);
      await shot(page, 'a-draft-payment-dialog-1440');
      await page.getByRole('button', { name: 'إلغاء', exact: true }).click();
      await page.waitForTimeout(1200);
      // put the invoice back the way it was
      const back = page.getByRole('button', { name: 'رجوع لمسودة' });
      if (await back.count()) {
        await back.click();
        await page.waitForTimeout(2000);
        await shot(page, 'a-draft-restored-1440');
      }
    }

    // (a) an issued invoice keeps the plain «تسجيل دفعة», once
    await page.goto(`${BASE}/invoices/${SENT}`, { waitUntil: 'domcontentloaded' });
    await settle(page);
    await shot(page, `a-sent-${label}`);

    // (b) the local mobile number the customer actually writes
    await page.goto(`${BASE}/leads/new`, { waitUntil: 'domcontentloaded' });
    await settle(page);
    const tel = page.locator('input[type="tel"]').first();
    await tel.fill('01012345678');
    await tel.blur();
    await page.waitForTimeout(600);
    await page.getByLabel('الإيميل').first().click().catch(() => {});
    await page.waitForTimeout(400);
    await shot(page, `b-lead-local-phone-${label}`);

    // (d) the integrations screen as a customer reads it
    await page.goto(`${BASE}/settings/integrations`, { waitUntil: 'domcontentloaded' });
    await settle(page);
    await shot(page, `d-integrations-${label}`);
    if (label === '1440') {
      await page.getByRole('button', { name: 'اطلب التفعيل' }).first().click();
      await page.waitForTimeout(900);
      await shot(page, 'd-integrations-sheet-1440');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }

    // (c) a property company still has its property report
    await page.goto(`${BASE}/reports`, { waitUntil: 'domcontentloaded' });
    await settle(page);
    await shot(page, `c-reports-property-${label}`);

    // (c) settings for a property company show the property switches
    await page.goto(`${BASE}/settings`, { waitUntil: 'domcontentloaded' });
    await settle(page);
    await shot(page, `c-settings-property-${label}`);
  }

  // ---------- the same tenant read as a trading company ----------
  const trading = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' });
  await trading.route(/\/rest\/v1\/tenants/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const rows = Array.isArray(body) ? body : [body];
    const patched = rows.map((row) => ({
      ...row,
      business_type: 'trading',
      enabled_modules: (row.enabled_modules ?? []).filter((m) => !PROPERTY.includes(m)),
    }));
    await route.fulfill({ response, json: Array.isArray(body) ? patched : patched[0] });
  });
  const tpage = await trading.newPage();
  tpage.on('pageerror', (e) => errors.push('trading pageerror: ' + String(e).slice(0, 200)));
  await signIn(tpage);

  for (const [width, height, label] of [
    [1440, 900, '1440'],
    [390, 844, '390'],
  ]) {
    await tpage.setViewportSize({ width, height });

    await tpage.goto(`${BASE}/reports`, { waitUntil: 'domcontentloaded' });
    await settle(tpage);
    await shot(tpage, `c-reports-trading-${label}`);

    await tpage.goto(`${BASE}/reports/developer`, { waitUntil: 'domcontentloaded' });
    await tpage.waitForTimeout(2500);
    await shot(tpage, `c-developer-redirect-${label}`);

    await tpage.goto(`${BASE}/settings`, { waitUntil: 'domcontentloaded' });
    await settle(tpage);
    await shot(tpage, `c-settings-trading-${label}`);
  }
} finally {
  await browser.close();
  server.kill('SIGTERM');
}

console.log('console errors:', JSON.stringify([...new Set(errors)].slice(0, 12), null, 1));
console.log('shots in', OUT);
