// Screenshots for the payment plans slice, against the live Supabase project with the test
// account, at 1440 and 390. Run a preview server first: `npm run build && npx vite preview --port 4173`.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4173';
const OUT = process.env.OUT ?? '/downloads/payment-plan-shots';
const EMAIL = process.env.CRM_TEST_EMAIL ?? '';
const PASSWORD = process.env.CRM_TEST_PASSWORD ?? '';
const DEAL_NEW = process.env.DEAL_NEW ?? '';
const DEAL_MIXED = process.env.DEAL_MIXED ?? '';

mkdirSync(OUT, { recursive: true });
const problems = [];

async function signIn(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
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
  });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${label}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`${label} pageerror: ${e.message}`));

  await signIn(page);

  if (label === 'desktop') {
    // The plan form with its live preview, filled but not saved.
    await page.goto(`${BASE}/deals/${DEAL_NEW}/payment-plan`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('input[name="total"]');
    await page.fill('input[name="total"]', '2400000');
    await page.fill('input[name="down"]', '480000');
    await page.fill('input[name="count"]', '8');
    await page.selectOption('select[name="frequency"]', 'quarterly');
    await page.fill('input[name="startDate"]', '2027-01-15');
    await page.fill('textarea[name="notes"]', 'عقد بيع وحدة 140م — مقدم 20% و8 أقساط ربع سنوية');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/desktop-plan-form-preview.png`, fullPage: true });
  }

  for (const [deal, name] of [
    [DEAL_NEW, 'plan-card'],
    [DEAL_MIXED, 'plan-card-mixed'],
  ]) {
    await page.goto(`${BASE}/deals/${deal}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=خطة الأقساط', { timeout: 30000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: true });
  }

  await context.close();
}

await browser.close();
console.log('problems:', problems.length ? problems.join('\n') : 'none');
