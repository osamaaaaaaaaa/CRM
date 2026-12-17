/**
 * The payments card on one invoice, scrolled into view inside the app's own `main` scroller.
 * Usage: node payments-shot.mjs
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4174;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = '/downloads/merged-shots';
const INVOICE = '/invoices/d25a4674-cf2e-4f5e-83ae-a130954d7a8e';
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: '/tmp/chain',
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
try {
  await waitForServer();
  for (const [width, height, label] of [
    [1440, 900, '1440'],
    [390, 844, '390'],
  ]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="email"]', 'crmtest1797339774064@example.com');
    await page.fill('input[type="password"]', 'TestPass123!');
    await page.click('button[type="submit"]');
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
    await page.waitForTimeout(2000);
    await page.goto(`${BASE}${INVOICE}`, { waitUntil: 'domcontentloaded' });
    await page
      .waitForFunction(
        () => {
          const main = document.querySelector('main');
          return main ? (main.innerText ?? '').includes('الدفعات المسجلة') : false;
        },
        undefined,
        { timeout: 25000 }
      )
      .catch(() => {});
    // The app scrolls its own main element, not the window.
    const heading = page.getByText('الدفعات المسجلة', { exact: false }).first();
    await heading.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/invoice-payments-${label}.png` });
    const card = page.locator('div.crm-card', { hasText: 'الدفعات المسجلة' }).first();
    if (await card.count()) {
      await card.screenshot({ path: `${OUT}/invoice-payments-card-${label}.png` });
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
