/**
 * Screenshots of the fixed screens, taken against a local preview of the built app, which
 * talks to the same Supabase project production talks to. Run one account per pass.
 *
 * Usage: node verify-ui.mjs owner|viewer
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const MODE = process.argv[2] ?? 'owner';
const ONLY = (process.argv[3] ?? '').split(',').filter(Boolean);
const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = '/downloads/merged-shots';
mkdirSync(OUT, { recursive: true });

const ACCOUNTS = {
  owner: { email: 'crmtest1797339774064@example.com', password: 'TestPass123!' },
  viewer: { email: 'qa.viewer.1@example.com', password: 'TestPass123!' },
};

const PLAN = {
  owner: [
    { name: 'visits', path: '/visits', wait: 'المعاينات', scroll: 'معاينة مكتب إداري' },
    { name: 'reminders', path: '/reminders', wait: 'التذكيرات', scroll: 'معاينة مكتب إداري' },
    { name: 'activities', path: '/activities', wait: 'المهام والأنشطة', scroll: 'بقلم' },
    { name: 'inventory', path: '/inventory', wait: 'المخزون', scroll: 'تحت الحد الأدنى' },
    {
      name: 'activity-log',
      path: '/activity-log',
      wait: 'سجل التدقيق',
      scroll: 'نية الشراء',
      fill: ['16/12/2026', '16/12/2026'],
    },
    { name: 'overview', path: '/overview', wait: 'لوحة المتابعة', scroll: 'التوقع المرجّح' },
    {
      name: 'invoice',
      path: '/invoices/107440e9-0a44-486d-a015-89758b3f3bed',
      wait: 'فاتورة',
      scroll: 'سند',
      bottom: true,
    },
    { name: 'brokers', path: '/brokers', wait: 'الوسطاء', scroll: 'العمولة' },
  ],
  viewer: [
    { name: 'leads', path: '/leads', wait: 'الليدز', scroll: 'الليدز' },
    { name: 'settings', path: '/settings', wait: 'مش مسموحلك', scroll: 'مش مسموحلك' },
    { name: 'lead-form', path: '/leads/new', wait: 'مش مسموحلك', scroll: 'مش مسموحلك' },
  ],
};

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
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[type="email"]', ACCOUNTS[MODE].email);
  await page.fill('input[type="password"]', ACCOUNTS[MODE].password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
  await page.waitForTimeout(2500);

  const steps = PLAN[MODE].filter((step) => ONLY.length === 0 || ONLY.includes(step.name));
  for (const step of steps) {
    for (const [width, height, label] of [
      [1440, 900, '1440'],
      [390, 844, '390'],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(`${BASE}${step.path}`, { waitUntil: 'domcontentloaded' });
      // The screens fetch the tenant on mount; wait until the loading line is gone.
      await page
        .waitForFunction(
          () => {
            const main = document.querySelector('main');
            if (!main) return false;
            const text = main.innerText ?? '';
            return text.length > 40 && !text.includes('جاري التحميل');
          },
          undefined,
          { timeout: 20000 }
        )
        .catch(() => {});
      await page.waitForTimeout(1500);
      if (step.fill) {
        const fields = page.locator('input[placeholder="يوم/شهر/سنة"]');
        await fields.nth(0).fill(step.fill[0]);
        await fields.nth(1).fill(step.fill[1]);
        await page.waitForTimeout(2500);
      }
      if (step.bottom) {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${OUT}/${MODE}-${step.name}-${label}-bottom.png` });
      }
      const target = page.getByText(step.scroll, { exact: false }).first();
      if (await target.count()) {
        await target.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(400);
      }
      await page.screenshot({ path: `${OUT}/${MODE}-${step.name}-${label}.png` });
    }
  }
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
