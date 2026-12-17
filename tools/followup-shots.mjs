import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4173';
const OWNER = { email: 'crmtest1797339774064@example.com', pass: 'TestPass123!' };
const SALES = { email: 'rep2.crmtest@example.com', pass: 'TestPass123!' };
const LEAD = 'ff6d4656-dbcc-49d3-a1b3-f2609bd662a4';
const DEAL = '260ffb94-9331-4dce-b881-a8bfb17260d8';

fs.mkdirSync('/downloads/shots', { recursive: true });
const out = { steps: [], consoleErrors: [] };

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});

async function session(who, width = 1440, height = 900) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ar-EG' });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') out.consoleErrors.push(String(m.text()).slice(0, 200));
  });
  page.on('pageerror', (e) => out.consoleErrors.push('pageerror ' + String(e).slice(0, 200)));
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page.fill('input[type=email]', who.email);
  await page.fill('input[type=password]', who.pass);
  await page.click('button[type=submit]');
  await page.waitForURL('**/overview', { timeout: 40000 });
  return { ctx, page };
}

async function setDisplayName(page, email, name) {
  const row = page.locator('tr', { hasText: email });
  await row.getByRole('button', { name: 'تعديل الاسم' }).click();
  const input = page.getByLabel('الاسم الظاهر');
  await input.fill(name);
  await page.getByRole('button', { name: 'حفظ', exact: true }).click();
  await page.waitForTimeout(1200);
  return await row.innerText();
}

// 1. Owner: set both display names through the team page.
{
  const { ctx, page } = await session(OWNER);
  await page.goto(BASE + '/team', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const ownerRow = await setDisplayName(page, OWNER.email, 'أسامة أحمد');
  const salesRow = await setDisplayName(page, SALES.email, 'أحمد سمير');
  out.steps.push({ step: 'team display names', ownerRow, salesRow });
  await page.screenshot({ path: '/downloads/shots/team-1440.png', fullPage: true });
  await ctx.close();
}

// 2. Sales (Ahmed) writes the first note on the lead, from the lead page.
{
  const { ctx, page } = await session(SALES);
  await page.goto(BASE + '/leads/' + LEAD, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const box = page.getByPlaceholder(/اكتب ملاحظة للفريق/);
  await box.fill('اتواصلت معاه وحجز معاينة الأسبوع الجاي');
  await page.getByRole('button', { name: 'إرسال' }).click();
  await page.waitForTimeout(2500);
  const text = await page.locator('section').first().innerText();
  out.steps.push({ step: 'sales note', saved: text.includes('اتواصلت معاه وحجز معاينة الأسبوع الجاي') });
  await ctx.close();
}

// 3. Owner writes the second note with Enter, then screenshots.
{
  const { ctx, page } = await session(OWNER);
  await page.goto(BASE + '/leads/' + LEAD, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const box = page.getByPlaceholder(/اكتب ملاحظة للفريق/);
  await box.click();
  await page.keyboard.type('العميل لم يرد');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);

  const timeline = page.locator('section', { hasText: 'سجل المتابعات والأنشطة على الليد' });
  const entries = await timeline.locator('li').allInnerTexts();
  const times = await timeline.locator('time').evaluateAll((nodes) =>
    nodes.map((n) => ({ text: n.textContent, title: n.getAttribute('title') }))
  );
  out.steps.push({ step: 'lead timeline', entries, times });
  await page.screenshot({ path: '/downloads/shots/lead-1440.png', fullPage: true });

  // width checks on the three record pages and the team page
  for (const [label, path] of [
    ['lead', '/leads/' + LEAD],
    ['deal', '/deals/' + DEAL],
    ['team', '/team'],
  ]) {
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      out.steps.push({ step: 'overflow', page: label, width, over });
      if (width === 390) {
        await page.screenshot({ path: `/downloads/shots/${label}-390.png`, fullPage: true });
      }
    }
  }

  // 4. Deal page: composer present, note goes in.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + '/deals/' + DEAL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const dealBox = page.getByPlaceholder(/اكتب ملاحظة للفريق/);
  out.steps.push({ step: 'deal composer', visible: await dealBox.isVisible() });
  await dealBox.fill('اتكلمنا على السعر النهائي');
  await page.getByRole('button', { name: 'إرسال' }).click();
  await page.waitForTimeout(2200);
  await page.screenshot({ path: '/downloads/shots/deal-1440.png', fullPage: true });

  await ctx.close();
}

await browser.close();
console.log(JSON.stringify(out, null, 1));
