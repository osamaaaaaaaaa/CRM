import { chromium } from '@playwright/test';
import fs from 'node:fs';
fs.mkdirSync('/downloads/shots', { recursive: true });
const BASE = 'http://127.0.0.1:4173';
const out = { steps: [], consoleErrors: [] };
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

await page.goto(BASE + '/contacts/new', { waitUntil: 'networkidle' });
await page.getByLabel('اسم العميل / المسؤول').fill('محمد النيل');
await page.getByLabel('رقم الموبايل').fill('+201098765432');
await page.getByRole('button', { name: 'حفظ' }).first().click();
try {
  await page.waitForURL(/\/contacts\/[0-9a-f-]{36}$/, { timeout: 20000 });
} catch (e) {
  out.steps.push({ step: 'contact save failed', url: page.url(), body: (await page.locator('body').innerText()).slice(0, 400) });
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
  process.exit(0);
}
const url = page.url();
await page.waitForTimeout(1500);

const box = page.getByPlaceholder('اكتب ملاحظة للفريق…');
out.steps.push({ step: 'contact composer', url, visible: await box.isVisible() });
await box.fill('العيل هييجي المعرض بكرة الساعة 5');
await page.keyboard.press('Enter');
await page.waitForTimeout(2500);
const card = page.locator('section', { hasText: 'سجل المتابعات والأنشطة' }).last();
out.steps.push({ step: 'contact timeline', entries: await card.locator('li').allInnerTexts() });
await page.screenshot({ path: '/downloads/shots/contact-1440.png', fullPage: true });

for (const width of [390, 360, 320]) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(800);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  out.steps.push({ step: 'overflow', page: 'contact', width, over });
  if (width === 390) await page.screenshot({ path: '/downloads/shots/contact-390.png', fullPage: true });
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
