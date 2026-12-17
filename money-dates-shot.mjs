/**
 * The two money-chain date surfaces, at both widths: the invoice form's issue/due fields and
 * the payment dialog's date field.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4175;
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

    // The invoice form: issue and due date as typed day-first fields.
    await page.goto(`${BASE}/invoices/new`, { waitUntil: 'domcontentloaded' });
    await page
      .waitForFunction(
        () => (document.querySelector('main')?.innerText ?? '').includes('تاريخ الإصدار'),
        undefined,
        { timeout: 25000 }
      )
      .catch(() => {});
    await page.waitForTimeout(1200);
    await page.getByText('تاريخ الإصدار', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {});
    await page.screenshot({ path: `${OUT}/invoice-form-${label}.png` });

    // The payment dialog on an invoice that has a recorded payment.
    await page.goto(`${BASE}${INVOICE}`, { waitUntil: 'domcontentloaded' });
    await page
      .waitForFunction(
        () => (document.querySelector('main')?.innerText ?? '').includes('المدفوع والمتبقي'),
        undefined,
        { timeout: 25000 }
      )
      .catch(() => {});
    await page.waitForTimeout(1200);
    const record = page.getByRole('button', { name: 'تسجيل دفعة' }).first();
    if (await record.count()) {
      await record.click();
      await page.waitForTimeout(900);
    }
    await page.screenshot({ path: `${OUT}/payment-dialog-${label}.png` });
    await context.close();
  }
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
