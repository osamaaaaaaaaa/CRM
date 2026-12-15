import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/quotations-shots';
const MODE = process.argv[2] ?? 'desktop';
mkdirSync(OUT, { recursive: true });

const EMAIL = 'crmtest1797339774064@example.com';
const PASS = 'TestPass123!';

const BUYER = 'مطاعم النيل الذهبي';
const LINE1 = 'توريد وتركيب 4 وحدات تكييف سبليت 2.25 حصان';
const LINE2 = 'تمديد مواسير نحاس ولوحة كهرباء للوحدات';
const NOTE = 'الأسعار تشمل التركيب والتشغيل والضمان سنتين. الصيانة الدورية اختيارية بعد كده.';

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(500);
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

async function fillQuotation(page, tag) {
  await page.goto(`${BASE}/quotations/new`, { waitUntil: 'networkidle' });
  await page.locator('#buyer_name').fill(BUYER);
  await page.locator('#buyer_tax_number').fill('512-345-678');

  await page.locator('#line-description-1').fill(LINE1);
  await page.locator('#line-quantity-1').fill('4');
  await page.locator('#line-unit-price-1').fill('24500');
  await page.locator('#line-item-code-1').fill('AC-225');

  await page.getByRole('button', { name: 'إضافة بند' }).click();
  await page.locator('#line-description-2').fill(LINE2);
  await page.locator('#line-quantity-2').fill('1');
  await page.locator('#line-unit-price-2').fill('6800');
  await page.locator('#line-item-code-2').fill('PIPE-SET');

  await page.locator('#discount_egp').fill('1500');
  await page.locator('#notes').fill(NOTE);
  await shot(page, `${tag}-quotation-editor`);

  await page.getByRole('button', { name: 'حفظ العرض' }).click();
  await page.waitForURL(/\/quotations\/[0-9a-f-]{36}$/, { timeout: 40_000 });
  await page.waitForTimeout(900);
  const url = page.url();
  await shot(page, `${tag}-quotation-detail`);
  return url;
}

const browser = await chromium.launch();
const viewport = MODE === 'narrow' ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const context = await browser.newContext({ viewport, locale: 'ar-EG' });
const page = await context.newPage();
const consoleErrors = [];
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});

await login(page);
const detailUrl = await fillQuotation(page, MODE);

// The printable quotation.
await page.getByRole('link', { name: 'نسخة للطباعة' }).click();
await page.waitForURL(/\/print$/, { timeout: 30_000 });
await page.getByText(BUYER).first().waitFor({ timeout: 20_000 });
await shot(page, `${MODE}-quotation-print`);

// Accept, then convert in one action.
await page.goto(detailUrl, { waitUntil: 'networkidle' });
// A new quotation is a draft: it is marked sent first, then the customer's answer.
const markSent = page.getByRole('button', { name: 'تحديد كمرسل' });
if (await markSent.count()) {
  await markSent.click();
  await page.waitForTimeout(900);
}
await page.getByRole('button', { name: 'العميل وافق' }).click();
await page.getByRole('button', { name: 'تحويل لفاتورة' }).waitFor({ timeout: 30_000 });
await page.waitForTimeout(600);
await shot(page, `${MODE}-quotation-accepted`);

await page.getByRole('button', { name: 'تحويل لفاتورة' }).click();
const dialog = page.getByRole('alertdialog');
await dialog.waitFor({ timeout: 20_000 });
await shot(page, `${MODE}-convert-confirm`, false);

await dialog.getByRole('button', { name: 'تحويل لفاتورة' }).click();
await page.waitForURL(/\/invoices\/[0-9a-f-]{36}$/, { timeout: 40_000 });
await page.waitForTimeout(1200);
await shot(page, `${MODE}-invoice-after-convert`);

console.log('final_url', page.url());
console.log('console_errors', consoleErrors.length, JSON.stringify(consoleErrors.slice(0, 5)));

await context.close();
await browser.close();
