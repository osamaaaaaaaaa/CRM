/**
 * Live verification screenshots for "the business type decides which modules a tenant has".
 *
 * Walks the real settings screen in the test tenant: the modules on عقارات, the same tenant
 * switched to برمجيات وخدمات تقنية (the real-estate group gone from the nav, /units showing
 * the "not enabled" screen), one module switched back on by hand for that type, and the
 * tenant put back on عقارات with everything on.
 *
 * Env: SHOT_BASE, SHOT_OUT, CRM_EMAIL, CRM_PASS, MODE (desktop|narrow).
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = process.env.SHOT_OUT ?? '/downloads/business-type-shots';
const MODE = process.env.MODE ?? 'desktop';
const EMAIL = process.env.CRM_EMAIL;
const PASS = process.env.CRM_PASS;

const VIEWPORT = MODE === 'narrow' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const DIR = `${OUT}/${MODE}`;
mkdirSync(DIR, { recursive: true });

const REAL_ESTATE_ONLY = ['الوحدات والإتاحة', 'الحجوزات', 'المشاريع', 'الوسطاء', 'المعاينات'];
const SALES_NAV = ['الليدز', 'الصفقات ومراحل البيع', 'عروض الأسعار', 'الفواتير'];
const TYPE_LABELS = {
  real_estate: 'عقارات',
  software: 'برمجيات وخدمات تقنية',
};

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: VIEWPORT });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (error) => consoleErrors.push(String(error)));

async function signIn() {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASS);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 40000 });
  await page.waitForLoadState('networkidle');
}

async function openSettings() {
  menuOpen = false;
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle' });
  await page.getByText('نوع النشاط والوحدات').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(900);
}

// On a phone the nav lives behind the menu button, so it has to be opened before it can be
// read or photographed; on a desktop the sidebar is always there.
let menuOpen = false;
async function ensureMenu() {
  if (MODE !== 'narrow' || menuOpen) return;
  await page.getByRole('button', { name: 'فتح القائمة' }).click();
  await page.waitForTimeout(500);
  menuOpen = true;
}

async function navText() {
  await ensureMenu();
  return (await page.locator('aside').innerText()).replace(/\s+/g, ' ');
}

async function shootSettings(tag) {
  await page.screenshot({ path: `${DIR}/${tag}-settings.png`, fullPage: true });
  await ensureMenu();
  if (MODE === 'narrow') {
    await page.screenshot({ path: `${DIR}/${tag}-nav.png`, fullPage: false });
  } else {
    await page.locator('aside').screenshot({ path: `${DIR}/${tag}-nav.png` });
  }
}

async function chooseType(label) {
  const field = page
    .locator('div.relative', { has: page.locator(`label:text-is("نوع النشاط")`) })
    .first();
  await field.locator('button').first().click();
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.waitForTimeout(400);
}

async function save() {
  const button = page.getByRole('button', { name: 'حفظ نوع النشاط والوحدات' });
  await button.click();
  await page.waitForTimeout(2500);
}

async function moduleRow(label) {
  return page.getByRole('button', { name: `تفعيل أو إيقاف وحدة ${label}` });
}

await signIn();

// 1. The tenant as it is: عقارات, every module on.
await openSettings();
const navRealEstate = await navText();
for (const label of [...REAL_ESTATE_ONLY, ...SALES_NAV]) {
  check(`nav shows ${label} on عقارات`, navRealEstate.includes(label));
}
await shootSettings('real-estate');

// 2. Switch to برمجيات وخدمات تقنية.
await chooseType(TYPE_LABELS.software);
const presetNotice = await page.getByText('الوحدات الافتراضية لنوع النشاط').first().isVisible();
check('the screen says the preset was applied before saving', presetNotice);
await shootSettings('software-before-save');
await save();
await openSettings();
const navSoftware = await navText();
for (const label of REAL_ESTATE_ONLY) {
  check(`nav hides ${label} on برمجيات`, !navSoftware.includes(label));
}
for (const label of SALES_NAV) {
  check(`nav keeps ${label} on برمجيات`, navSoftware.includes(label));
}
await shootSettings('software');

// 3. A disabled module's route says so instead of rendering the screen.
await page.goto(`${BASE}/units`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const disabledText = await page.locator('main').innerText();
check(
  '/units shows the not-enabled screen on برمجيات',
  disabledText.includes('مش مفعّلة لنشاط شركتك') && disabledText.includes('افتح إعدادات الشركة')
);
check('/units renders no unit table on برمجيات', !disabledText.includes('كود الوحدة'));
await page.screenshot({ path: `${DIR}/software-units-disabled.png`, fullPage: false });

// 4. A hand toggle beats the preset: وحدات switched back on for a software tenant.
await openSettings();
await (await moduleRow('الوحدات والإتاحة')).click();
await save();
await openSettings();
const navManual = await navText();
check('nav shows وحدات after switching it on by hand', navManual.includes('الوحدات والإتاحة'));
await page.screenshot({ path: `${DIR}/software-manual-units-settings.png`, fullPage: true });
await page.goto(`${BASE}/units`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const unitsText = await page.locator('main').innerText();
check(
  '/units renders for برمجيات once the module is on',
  !unitsText.includes('مش مفعّلة لنشاط شركتك')
);
await page.screenshot({ path: `${DIR}/software-units-manual-on.png`, fullPage: false });

// 5. Put it back: عقارات, every module on again.
await openSettings();
await (await moduleRow('الوحدات والإتاحة')).click();
await save();
await openSettings();
await chooseType(TYPE_LABELS.real_estate);
await save();
await openSettings();
const navRestored = await navText();
for (const label of [...REAL_ESTATE_ONLY, ...SALES_NAV]) {
  check(`nav shows ${label} after restoring عقارات`, navRestored.includes(label));
}
await shootSettings('restored-real-estate');

check('console stayed clean', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

writeFileSync(`${DIR}/checks.json`, JSON.stringify({ mode: MODE, checks }, null, 2));
console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed`);
await browser.close();
if (checks.some((c) => !c.ok)) process.exitCode = 1;
