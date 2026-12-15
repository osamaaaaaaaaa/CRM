/**
 * Live verification for the forecast and targets slice.
 *
 * Seeds deals and one monthly target in the test tenant through the REST API with the signed-in
 * user's own token (RLS applies), walks the screens at 1440 and 390, captures the states, and
 * reconciles the forecast's won figure against /reports and the cash figures against
 * /collections. Everything it creates is deleted again at the end.
 *
 * Env: SUPA_URL, SUPA_KEY, CRM_EMAIL, CRM_PASS, SHOT_BASE.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/forecast-shots';
const SUPA = process.env.SUPA_URL;
const KEY = process.env.SUPA_KEY;
const EMAIL = process.env.CRM_EMAIL;
const PASS = process.env.CRM_PASS;

mkdirSync(OUT, { recursive: true });

let token = '';
let userId = '';

async function signIn() {
  const response = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  });
  const body = await response.json();
  if (!body.access_token) throw new Error(`sign-in failed: ${JSON.stringify(body)}`);
  token = body.access_token;
  userId = body.user.id;
}

async function rest(path, init = {}) {
  const response = await fetch(`${SUPA}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} -> ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const created = { deals: [], targets: [] };

function monthStart() {
  const now = new Date(Date.now() + 2 * 3600_000);
  return `${now.toISOString().slice(0, 7)}-01`;
}

async function seed() {
  const stages = await rest('pipeline_stages?select=*&order=position.asc');
  const won = stages.find((stage) => stage.is_won);
  const lost = stages.find((stage) => stage.is_lost);
  const open = stages.filter((stage) => !stage.is_won && !stage.is_lost);
  if (!won || !lost || open.length < 2) throw new Error('pipeline stages are not seeded');

  const month = monthStart().slice(0, 7);
  const plan = [
    {
      title: 'توريد وحدات إضاءة',
      stage: won,
      amount: 25_000_000,
      created: `${month}-05T10:00:00Z`,
    },
    { title: 'عقد صيانة سنوي', stage: won, amount: 8_000_000, created: '2026-11-10T10:00:00Z' },
    {
      title: 'تشطيب فرع مدينة نصر',
      stage: open[1],
      amount: 40_000_000,
      created: `${month}-02T10:00:00Z`,
      close: `${month}-20`,
    },
    {
      title: 'أعمدة إنارة كمبوند',
      stage: open[0],
      amount: 12_000_000,
      created: `${month}-03T10:00:00Z`,
      close: `${month}-28`,
    },
    {
      title: 'توريد لوحات توزيع',
      stage: open[1],
      amount: 30_000_000,
      created: `${month}-04T10:00:00Z`,
      close: '2027-01-15',
    },
    {
      title: 'دراسة شبكة تأريض',
      stage: open[0],
      amount: 9_000_000,
      created: `${month}-06T10:00:00Z`,
      close: null,
    },
    { title: 'مشروع ملغى', stage: lost, amount: 3_000_000, created: `${month}-08T10:00:00Z` },
  ];

  // Idempotent: a crashed earlier run leaves its rows behind, so clear this run's own
  // titles and this user's target for the month before writing them again.
  const titles = plan.map((item) => encodeURIComponent(item.title)).join(',');
  await rest(`deals?title=in.(${titles})`, { method: 'DELETE' });
  await rest(`sales_targets?user_id=eq.${userId}&period_start=eq.${monthStart()}`, {
    method: 'DELETE',
  });

  for (const item of plan) {
    const [row] = await rest('deals', {
      method: 'POST',
      body: JSON.stringify({
        title: item.title,
        stage_id: item.stage.id,
        amount_minor: item.amount,
        expected_close_date: item.close ?? null,
        owner_id: userId,
        created_at: item.created,
      }),
    });
    created.deals.push(row.id);
  }

  const [target] = await rest('sales_targets', {
    method: 'POST',
    body: JSON.stringify({
      user_id: userId,
      period_start: monthStart(),
      target_minor: 60_000_000,
    }),
  });
  created.targets.push(target.id);

  return { stages, won, lost, open, month };
}

async function cleanup() {
  for (const id of created.targets) {
    await rest(`sales_targets?id=eq.${id}`, { method: 'DELETE' }).catch(() => {});
  }
  for (const id of created.deals) {
    await rest(`deals?id=eq.${id}`, { method: 'DELETE' }).catch(() => {});
  }
}

function moneyToMinor(text) {
  const normalised = text
    .replace(/\u066c/g, '')
    .replace(/\u066b/g, '.')
    .replace(/,/g, '')
    .replace(/[^\d.-]/g, '');
  const match = normalised.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  return Math.round(Number(match[0]) * 100);
}

async function cardValue(page, label) {
  await page.waitForTimeout(1300);
  return page.evaluate((wanted) => {
    const cards = [...document.querySelectorAll('.crm-card')];
    for (const card of cards) {
      const paragraphs = [...card.querySelectorAll('p')];
      if (paragraphs[0]?.textContent?.trim() === wanted) {
        return paragraphs[1]?.textContent?.trim() ?? null;
      }
    }
    return null;
  }, label);
}

async function signInThroughUi(browser, viewport) {
  const context = await browser.newContext({
    viewport,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASS);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 30_000 });
  return { context, page, consoleErrors };
}

async function shot(page, name) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log('saved', `${name}.png`);
}

const report = {};

await signIn();
console.log('signed in as', EMAIL);
const seeded = await seed();
console.log('seeded', created.deals.length, 'deals and', created.targets.length, 'target');

// what the database says the numbers should be
const deals = await rest('deals?select=*');
const stages = await rest('pipeline_stages?select=*');
const month = seeded.month;
const stageById = new Map(stages.map((stage) => [stage.id, stage]));
const inside = (iso) => iso.slice(0, 7) === month;
const openThisMonth = deals.filter(
  (deal) =>
    !stageById.get(deal.stage_id).is_won &&
    !stageById.get(deal.stage_id).is_lost &&
    deal.expected_close_date &&
    deal.expected_close_date.slice(0, 7) === month
);
const wonThisMonth = deals.filter(
  (deal) => stageById.get(deal.stage_id).is_won && inside(deal.created_at)
);
report.expected = {
  wonMinor: wonThisMonth.reduce((sum, deal) => sum + deal.amount_minor, 0),
  weightedMinor: openThisMonth.reduce(
    (sum, deal) =>
      sum + Math.round((deal.amount_minor * stageById.get(deal.stage_id).probability) / 100),
    0
  ),
  targetMinor: 60_000_000,
  openCount: openThisMonth.length,
};
report.expected.forecastMinor = report.expected.wonMinor + report.expected.weightedMinor;

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

// ---------- desktop ----------
{
  const { context, page, consoleErrors } = await signInThroughUi(browser, {
    width: 1440,
    height: 900,
  });

  await page.goto(`${BASE}/forecast`, { waitUntil: 'networkidle' });
  await page.getByText('التوقع بيتحسب إزاي').waitFor();
  report.forecastScreen = {
    forecastMinor: moneyToMinor(await cardValue(page, 'توقع الشهر')),
    wonMinor: moneyToMinor(await cardValue(page, 'محقّق الشهر')),
    targetMinor: moneyToMinor(await cardValue(page, 'هدف الشهر')),
    gapMinor: moneyToMinor(await cardValue(page, 'الباقي للهدف')),
  };
  report.reconcileLine = await page.locator('p', { hasText: 'التحقق:' }).first().innerText();
  await shot(page, 'forecast-desktop');

  await page.getByRole('button', { name: 'أهداف الفريق' }).click();
  await page.getByText('أهداف الشهر لكل مندوب').waitFor();
  await page.waitForTimeout(800);
  await shot(page, 'forecast-targets-desktop');

  // the targets tab can set a number, and the forecast follows it
  const targetInput = page.locator('input[name^="target-"]').first();
  await targetInput.fill('700000');
  await page.getByRole('button', { name: 'حفظ' }).first().click();
  await page.waitForTimeout(2500);
  const targets = await rest('sales_targets?select=*');
  report.targetSave = {
    rows: targets.length,
    targetMinor: targets[0]?.target_minor ?? null,
    periodStart: targets[0]?.period_start ?? null,
  };
  await shot(page, 'forecast-targets-after-save-desktop');

  // put the target back so the rest of the run reads the seeded plan
  await rest(`sales_targets?id=eq.${targets[0].id}`, {
    method: 'PATCH',
    body: JSON.stringify({ target_minor: 60_000_000 }),
  });

  // /reports, same month, same won figure
  await page.goto(`${BASE}/reports`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'الشهر ده' }).click();
  await page.waitForTimeout(1500);
  report.reportsScreen = {
    wonMinor: moneyToMinor(await cardValue(page, 'قيمة الصفقات المكسوبة')),
  };
  await shot(page, 'reports-this-month-desktop');

  await page.goto(`${BASE}/collections`, { waitUntil: 'networkidle' });
  await page.getByText('أعمار المتأخرات').waitFor();
  report.collectionsScreen = {
    outstandingMinor: moneyToMinor(await cardValue(page, 'إجمالي المستحق')),
  };

  report.desktopConsoleErrors = consoleErrors;
  await context.close();
}

// ---------- narrow ----------
{
  const { context, page, consoleErrors } = await signInThroughUi(browser, {
    width: 390,
    height: 844,
  });

  await page.goto(`${BASE}/forecast`, { waitUntil: 'networkidle' });
  await page.getByText('التوقع بيتحسب إزاي').waitFor();
  await shot(page, 'forecast-mobile');

  await page.getByRole('button', { name: 'أهداف الفريق' }).click();
  await page.getByText('أهداف الشهر لكل مندوب').waitFor();
  await page.waitForTimeout(600);
  await shot(page, 'forecast-targets-mobile');

  report.mobileConsoleErrors = consoleErrors;
  await context.close();
}

// ---------- empty states ----------
{
  const { context, page, consoleErrors } = await signInThroughUi(browser, {
    width: 1440,
    height: 900,
  });

  await page.route('**/rest/v1/deals?*', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/rest/v1/sales_targets?*', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.goto(`${BASE}/forecast`, { waitUntil: 'networkidle' });
  await page.getByText('مفيش صفقات ولا أهداف لسه').first().waitFor();
  await shot(page, 'forecast-empty-desktop');

  // deals present, no targets yet: the targets tab's own empty state
  await page.unroute('**/rest/v1/deals?*');
  await page.goto(`${BASE}/forecast`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'أهداف الفريق' }).click();
  await page.getByText('مفيش أهداف محددة للشهر ده').first().waitFor();
  await page.waitForTimeout(600);
  await shot(page, 'forecast-targets-empty-desktop');

  report.emptyConsoleErrors = consoleErrors;
  await context.close();
}

await browser.close();
await cleanup();
console.log('cleaned up');
console.log(JSON.stringify(report, null, 2));
