import { chromium } from '@playwright/test';
const BASE = 'http://127.0.0.1:4173';
const LEAD = 'c5c2699e-2d23-484b-8ab1-0a92f813e935';
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;
const out = { consoleErrors: [], steps: {} };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ar-EG' });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') out.consoleErrors.push(String(m.text()).slice(0, 200)); });
page.on('pageerror', (e) => out.consoleErrors.push('pageerror ' + String(e).slice(0, 200)));
await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
await page.fill('input[type=email]', 'crmtest1797339774064@example.com');
await page.fill('input[type=password]', 'TestPass123!');
await page.click('button[type=submit]');
await page.waitForURL('**/overview', { timeout: 40000 });
await page.goto(BASE + '/leads/' + LEAD, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const text = await page.locator('body').innerText();
out.steps.lead = {
  emailsOnPage: text.match(EMAIL) ?? null,
  activitiesNewLinks: await page.locator('a[href*="/activities/new"]').count(),
  entries: await page.locator('ol > li').count(),
  authors: await page.locator('ol > li p.font-semibold').allInnerTexts(),
  times: await page.locator('ol time').allInnerTexts(),
  header: (await page.locator('header').first().innerText()).replace(/\s+/g, ' ').slice(0, 220),
  matchButton: (await page.getByRole('button', { name: /مطابقة الوحدات/ }).innerText()).replace(/\s+/g, ' ').trim(),
  scroll1440: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
};
await page.screenshot({ path: '/downloads/shots/lead-1440.png', fullPage: true });
await page.getByRole('button', { name: /مطابقة الوحدات/ }).click();
await page.waitForTimeout(800);
out.steps.sheet = {
  open: await page.getByRole('dialog').isVisible(),
  title: await page.getByRole('dialog').locator('h2').innerText(),
  matches: await page.getByRole('dialog').locator('ul > li').count(),
  bodyLocked: await page.evaluate(() => document.body.style.overflow),
};
await page.screenshot({ path: '/downloads/shots/lead-1440-matching.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
out.steps.sheet.closedOnEscape = (await page.getByRole('dialog').count()) === 0;
for (const width of [390, 360, 320]) {
  await page.setViewportSize({ width, height: 844 });
  await page.waitForTimeout(350);
  out.steps['scroll' + width] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.screenshot({ path: '/downloads/shots/lead-390.png', fullPage: true });
await page.getByRole('button', { name: /مطابقة الوحدات/ }).click();
await page.waitForTimeout(700);
await page.screenshot({ path: '/downloads/shots/lead-390-matching.png' });
out.steps.sheet.mobileOpen = await page.getByRole('dialog').isVisible();
await browser.close();
console.log(JSON.stringify(out, null, 1));
