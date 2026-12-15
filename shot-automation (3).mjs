import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * Screenshots for the automation slice, against the live project and a real test tenant.
 * Nothing is mocked: the rule is written through the form, the deal is a real deal, and the
 * run log rows come from the database the app just wrote to.
 */

const BASE = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const OUT = '/downloads/automation-shots';
mkdirSync(OUT, { recursive: true });

const EMAIL = 'crmtest1797339774064@example.com';
const PASSWORD = 'TestPass123!';
const STAGE = 'عرض سعر مرسل';
const RULE_NAME = 'متابعة عرض السعر';
const DEAL_TITLE = `توريد أجهزة لشركة النيل ${Date.now()}`;

const evidence = { ruleName: RULE_NAME, dealTitle: DEAL_TITLE, stage: STAGE };

async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log('saved', `${name}.png`);
}

function selectByLabel(page, labelText) {
  return page.locator(`xpath=//label[normalize-space()='${labelText}']/following-sibling::button`);
}

async function pick(page, labelText, optionText) {
  await selectByLabel(page, labelText).first().click();
  const popover = page.locator('.animate-popover-in').last();
  await popover.getByRole('button', { name: optionText, exact: true }).click();
}

async function prepare(browser, viewport) {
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
  page.on('pageerror', (error) => consoleErrors.push(String(error)));

  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'دخول' }).click();
  await page.waitForURL('**/overview', { timeout: 30_000 });
  return { context, page, consoleErrors };
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

{
  const { context, page, consoleErrors } = await prepare(browser, { width: 1440, height: 1000 });

  // 1. The rules screen, before this slice has any rule.
  await page.goto(`${BASE}/automation`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'الأتمتة' }).first().waitFor({ timeout: 20_000 });
  await shot(page, 'automation-empty-desktop');

  // 2. Write the rule through the form, in the order he would say it.
  await page.getByRole('button', { name: 'قاعدة جديدة' }).click();
  await page.waitForURL('**/automation/new', { timeout: 15_000 });
  await page.locator('input[name=name]').fill(RULE_NAME);
  await pick(page, 'المرحلة', STAGE);
  await shot(page, 'automation-form-desktop');
  evidence.previewSentence = await page
    .locator('p.text-sm.font-semibold.leading-relaxed')
    .last()
    .innerText();

  await page.getByRole('button', { name: 'حفظ القاعدة' }).click();
  await page.waitForURL('**/automation', { timeout: 20_000 });
  await page.getByRole('heading', { name: RULE_NAME }).waitFor({ timeout: 20_000 });
  await shot(page, 'automation-rules-desktop');
  evidence.ruleSentence = await page.locator('article').first().locator('p').first().innerText();

  // 3. A real deal, then the stage move the rule waits for.
  await page.goto(`${BASE}/deals/new`, { waitUntil: 'networkidle' });
  await page.locator('input[name=title]').fill(DEAL_TITLE);
  await page.locator('input[name=amount_egp]').fill('150000');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await page.waitForURL(/\/deals/, { timeout: 20_000 });
  if (/\/deals\/?$/.test(new URL(page.url()).pathname)) {
    await page.getByRole('link', { name: DEAL_TITLE }).first().click();
  }
  await page.getByRole('heading', { name: DEAL_TITLE }).waitFor({ timeout: 20_000 });
  await page
    .getByRole('button', { name: new RegExp(STAGE) })
    .first()
    .click();
  await page.waitForTimeout(3500);
  await shot(page, 'automation-deal-moved-desktop', false);
  evidence.dealUrl = page.url();

  // 4. The log, showing what the rule actually did on that deal.
  await page.goto(`${BASE}/automation`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: RULE_NAME }).waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await shot(page, 'automation-log-desktop');
  evidence.logRows = await page.locator('tbody tr').allInnerTexts();

  evidence.desktopConsoleErrors = consoleErrors;
  await context.close();
}

{
  const { context, page, consoleErrors } = await prepare(browser, { width: 390, height: 844 });
  await page.goto(`${BASE}/automation`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'الأتمتة' }).first().waitFor({ timeout: 20_000 });
  await shot(page, 'automation-rules-narrow');
  evidence.narrowConsoleErrors = consoleErrors;
  await context.close();
}

await browser.close();
writeFileSync(`${OUT}/evidence.json`, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence, null, 2));
console.log('done');
