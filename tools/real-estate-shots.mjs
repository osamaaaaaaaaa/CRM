/**
 * Live verification for the real estate reservations, brokers and visits slice.
 *
 * Seeds one broker, two holds and three visits in the test tenant through the REST API with the
 * signed-in user's own token (RLS applies), then walks the real screens at 1440 and 390.
 *
 * Env: SUPA_URL, SUPA_KEY, CRM_EMAIL, CRM_PASS, SHOT_BASE, MODE.
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const MODE = process.env.MODE ?? 'desktop';
const OUT = `/downloads/real-estate-shots/${MODE}`;
const SUPA = process.env.SUPA_URL;
const KEY = process.env.SUPA_KEY;
const EMAIL = process.env.CRM_EMAIL;
const PASS = process.env.CRM_PASS;

mkdirSync(OUT, { recursive: true });

let token = '';
async function signIn() {
  const response = await fetch(`${SUPA}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  });
  const body = await response.json();
  if (!body.access_token) throw new Error(`sign-in failed: ${JSON.stringify(body)}`);
  token = body.access_token;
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
const rpc = (fn, args) => rest(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });

const report = {};

async function seed() {
  const leads = await rest('leads?select=id,name&limit=3');
  const units = await rest('units?select=id,code,status,price_minor&limit=8');
  const free = units.filter((unit) => unit.status === 'available').slice(0, 2);
  report.units = units.map((unit) => `${unit.code}:${unit.status}`);

  const brokers = await rest('brokers?select=id,name&limit=5');
  if (brokers.length === 0) {
    await rest('brokers', {
      method: 'POST',
      body: JSON.stringify({
        name: 'محمد عبد الرحمن',
        phone: '+201112223334',
        company_name: 'مكتب النخبة العقاري',
        commission_type: 'percent',
        commission_percent: 2.5,
        is_active: true,
      }),
    });
  }
  if (!brokers.some((broker) => broker.name === 'هدى شريف'))
    await rest('brokers', {
      method: 'POST',
      body: JSON.stringify({
        name: 'هدى شريف',
        phone: '+201223334455',
        company_name: 'سماسرة الدلتا',
        commission_type: 'amount',
        commission_amount_minor: 500000,
        is_active: true,
      }),
    });

  const holds = [];
  for (const [index, unit] of free.entries()) {
    try {
      const hold = await rpc('create_unit_hold', {
        p_unit_id: unit.id,
        p_hours: index === 0 ? 6 : 72,
        p_lead_id: leads[index]?.id ?? null,
        p_customer_name: index === 0 ? 'أحمد فتحي' : 'سارة منصور',
        p_customer_phone: '+201090000000',
        p_note: index === 0 ? 'محتاج يرد النهاردة' : null,
      });
      holds.push(hold);
    } catch (error) {
      report[`hold${index}`] = String(error).slice(0, 120);
    }
  }
  report.holds = holds.map((hold) => ({
    unit: hold.unit_id.slice(0, 8),
    expires: hold.expires_at,
  }));

  const now = Date.now();
  const plan = [
    { title: 'معاينة شقة NX-A-101', when: now + 3 * 3600_000, status: 'scheduled' },
    { title: 'معاينة فيلا الشيخ زايد', when: now + 26 * 3600_000, status: 'scheduled' },
    { title: 'معاينة مكتب إداري', when: now - 26 * 3600_000, status: 'done' },
  ];
  const existingVisits = await rest('unit_visits?select=id&limit=1');
  if (existingVisits.length > 0) {
    report.visits = 'already seeded';
    return { leads, units, holds, visits: [] };
  }
  const visits = [];
  for (const item of plan) {
    const [visit] = await rest('unit_visits', {
      method: 'POST',
      body: JSON.stringify({
        unit_id: units[0]?.id ?? null,
        lead_id: leads[0].id,
        title: item.title,
        scheduled_at: new Date(item.when).toISOString(),
        duration_minutes: 30,
        status: item.status,
        notes: 'معاينة تجريبية',
      }),
    });
    visits.push(visit);
  }
  report.visits = visits.length;
  return { leads, units, holds, visits };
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
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log('saved', name);
}

await signIn();
const seeded = await seed();
console.log('seeded', JSON.stringify(report).slice(0, 400));

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const viewport = MODE === 'narrow' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const { context, page, consoleErrors } = await signInThroughUi(browser, viewport);

await page.goto(`${BASE}/reservations`, { waitUntil: 'networkidle' });
await page.getByText('الحجوزات').first().waitFor();
await shot(page, 'reservations');

await page.getByRole('button', { name: 'حجز جديد' }).first().click();
await page.getByRole('dialog').waitFor();
await shot(page, 'reservations-dialog');
await page.getByRole('dialog').getByRole('button', { name: 'إلغاء' }).click();

await page.goto(`${BASE}/visits`, { waitUntil: 'networkidle' });
await page.getByText('المعاينات').first().waitFor();
await shot(page, 'visits');

await page.getByRole('button', { name: 'معاينة جديدة' }).first().click();
await page.getByRole('dialog').waitFor();
await shot(page, 'visits-dialog');
await page.getByRole('dialog').getByRole('button', { name: 'إلغاء' }).click();

await page.goto(`${BASE}/brokers`, { waitUntil: 'networkidle' });
await page.getByText('الوسطاء').first().waitFor();
await shot(page, 'brokers');

// the visit on the lead timeline
await page.goto(`${BASE}/leads/${seeded.leads[0].id}`, { waitUntil: 'networkidle' });
await page.getByText('آخر الأنشطة').first().waitFor();
await shot(page, 'lead-timeline-with-visit');

report.consoleErrors = consoleErrors;
console.log(JSON.stringify(report, null, 2));
await context.close();
await browser.close();
