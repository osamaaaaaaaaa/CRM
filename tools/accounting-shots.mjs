// Screenshots for the accounting export, against the live Supabase project with the test
// account, at 1440 and 390. Build first, then serve: `npm run build && npx vite preview --port 4173`.
// CRM_TEST_EMAIL and CRM_TEST_PASSWORD are passed in the environment, never committed.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4173';
const OUT = process.env.OUT ?? '/downloads/accounting-shots';
const EMAIL = process.env.CRM_TEST_EMAIL ?? '';
const PASSWORD = process.env.CRM_TEST_PASSWORD ?? '';
const FROM = process.env.EXPORT_FROM ?? '2026-12-01';
const TO = process.env.EXPORT_TO ?? '2026-12-16';

mkdirSync(OUT, { recursive: true });
const problems = [];

async function signIn(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
}

async function fillRange(page) {
  await page.getByRole('button', { name: 'مدى مخصص' }).click();
  await page.fill('input[name="accounting-from"]', FROM);
  await page.fill('input[name="accounting-to"]', TO);
  await page.check('input[name="section-customers"]');
  await page.waitForSelector('[data-testid="accounting-summary"]', { timeout: 30000 });
  await page.waitForTimeout(800);
}

const browser = await chromium.launch();

for (const [width, height, label] of [
  [1440, 900, 'desktop'],
  [390, 844, 'narrow'],
]) {
  const context = await browser.newContext({
    viewport: { width, height },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${label}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`${label} pageerror: ${e.message}`));

  await signIn(page);
  await page.goto(`${BASE}/accounting`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('button:has-text("مدى مخصص")', { timeout: 30000 });
  await fillRange(page);

  await page.screenshot({ path: `${OUT}/${label}-accounting-export.png`, fullPage: true });

  if (label === 'desktop') {
    const summary = await page.locator('[data-testid="accounting-summary"]').innerText();
    console.log('SUMMARY\n' + summary);

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.getByRole('button', { name: 'تنزيل ملف التصدير' }).click(),
    ]);
    const saved = `${OUT}/${download.suggestedFilename()}`;
    await download.saveAs(saved);
    console.log('DOWNLOADED', saved);

    // The CSV path writes one file per chosen section.
    await page.getByRole('button', { name: 'CSV' }).click();
    const downloads = [];
    page.on('download', (item) => downloads.push(item));
    await page.getByRole('button', { name: 'تنزيل ملف التصدير' }).click();
    await page.waitForTimeout(4000);
    for (const item of downloads) {
      const name = item.suggestedFilename();
      await item.saveAs(`${OUT}/${name}`);
      console.log('DOWNLOADED', `${OUT}/${name}`);
    }
    await page.screenshot({ path: `${OUT}/desktop-accounting-after-download.png`, fullPage: true });
  }

  await context.close();
}

await browser.close();
console.log('PROBLEMS', JSON.stringify(problems, null, 1));
