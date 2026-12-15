/**
 * Live verification screenshots for the real-estate inventory slice.
 *
 * Seeds one project with units through the REST API using the signed-in user's own token
 * (RLS applies, tenant comes from the JWT), then walks the real screens: the projects list,
 * a project with its units, the availability view unfiltered and filtered, and a unit page
 * with its gallery, status control and (absent) linked deal.
 *
 * Env: SUPA_URL, SUPA_KEY, CRM_EMAIL, CRM_PASS, SHOT_BASE, MODE (desktop|narrow).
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

async function seed() {
  const existing = await rest('projects?select=id,name&name=eq.كمبوند النخيل');
  let projectId = existing[0]?.id;
  if (!projectId) {
    const created = await rest('projects', {
      method: 'POST',
      body: JSON.stringify({
        name: 'كمبوند النخيل',
        developer: 'شركة النخيل للتطوير العقاري',
        location: 'القاهرة الجديدة - التجمع الخامس',
        description:
          'كمبوند سكني على 12 فدان، ثلاث مراحل، ومركز تجاري على الشارع الرئيسي. التسليم تدريجي من 2027.',
        start_date: '2026-03-01',
      }),
    });
    projectId = created[0].id;
  }

  const secondExisting = await rest('projects?select=id&name=eq.برج المعادي بلازا');
  if (secondExisting.length === 0) {
    await rest('projects', {
      method: 'POST',
      body: JSON.stringify({
        name: 'برج المعادي بلازا',
        developer: 'المعادي للاستثمار العقاري',
        location: 'المعادي - كورنيش النيل',
        description: 'برج إداري وتجاري على 18 دور، وحدات جاهزة للتسليم الفوري.',
        start_date: '2025-06-01',
      }),
    });
  }

  const units = [
    {
      code: 'NX-A-101',
      unit_type: 'residential',
      area_sqm: 145.5,
      bedrooms: 3,
      bathrooms: 2,
      floor: 'الأول',
      building: 'عمارة A',
      price_minor: 480000000,
      status: 'available',
    },
    {
      code: 'NX-A-204',
      unit_type: 'residential',
      area_sqm: 175,
      bedrooms: 4,
      bathrooms: 3,
      floor: 'الثاني',
      building: 'عمارة A',
      price_minor: 620000000,
      status: 'reserved',
    },
    {
      code: 'NX-B-305',
      unit_type: 'residential',
      area_sqm: 110,
      bedrooms: 2,
      bathrooms: 1,
      floor: 'الثالث',
      building: 'عمارة B',
      price_minor: 340000000,
      status: 'sold',
    },
    {
      code: 'NX-M-01',
      unit_type: 'commercial',
      area_sqm: 60,
      bedrooms: 0,
      bathrooms: 1,
      floor: 'الأرضي',
      building: 'المول',
      price_minor: 250000000,
      status: 'contracted',
    },
  ];

  const existingUnits = await rest(
    `units?select=code&project_id=eq.${projectId}&limit=20`
  );
  const codes = new Set(existingUnits.map((unit) => unit.code));
  for (const unit of units) {
    if (codes.has(unit.code)) continue;
    await rest('units', {
      method: 'POST',
      body: JSON.stringify({ ...unit, project_id: projectId }),
    });
  }

  // Keep the four demo units on their intended statuses: another slice may have reserved
  // or sold one of them while testing its own screens in the same tenant.
  for (const unit of units) {
    await rest(`units?project_id=eq.${projectId}&code=eq.${unit.code}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: unit.status }),
    });
  }

  const all = await rest(`units?select=id,code&project_id=eq.${projectId}&order=code.asc`);
  return { projectId, units: all };
}

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log('saved', name);
}

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASS);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 40_000 });
}

const browser = await chromium.launch();
const viewport = MODE === 'narrow' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const context = await browser.newContext({ viewport, locale: 'ar-EG' });
const page = await context.newPage();
const consoleMessages = [];
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning') {
    consoleMessages.push(`${message.type()}: ${message.text()}`);
  }
});

await signIn();
const seeded = await seed();
await login(page);

await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await shot(page, 'projects-list');

await page.goto(`${BASE}/projects/${seeded.projectId}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await shot(page, 'project-detail');

await page.goto(`${BASE}/units`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await shot(page, 'units-availability');

// Filter to the residential units of this project, which is the screen's main job.
// The three filter triggers are the buttons still reading «الكل»: project, type, status.
await page.locator('button:has-text("الكل")').nth(0).click();
await page.waitForTimeout(400);
await page.locator('div.absolute.z-40 button').filter({ hasText: 'كمبوند النخيل' }).first().click();
await page.waitForTimeout(700);
await page.locator('button:has-text("الكل")').nth(0).click();
await page.waitForTimeout(400);
await page.locator('div.absolute.z-40 button').filter({ hasText: 'سكني' }).first().click();
await page.waitForTimeout(900);
await shot(page, 'units-filtered');

const unitId = seeded.units.find((unit) => unit.code === 'NX-A-204')?.id ?? seeded.units[0]?.id;
if (unitId) {
  await page.goto(`${BASE}/units/${unitId}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await shot(page, 'unit-detail');
}

console.log('console errors/warnings:', consoleMessages.length);
for (const message of consoleMessages.slice(0, 10)) console.log('  ', message);

await browser.close();
console.log('done', MODE);
