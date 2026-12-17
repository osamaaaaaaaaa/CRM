import { chromium } from '@playwright/test';
const BASE = 'http://127.0.0.1:4173';
const LEAD = 'ff6d4656-dbcc-49d3-a1b3-f2609bd662a4';
const out = { steps: [], consoleErrors: [] };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-EG' });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') out.consoleErrors.push(String(m.text()).slice(0, 160)); });
page.on('pageerror', (e) => out.consoleErrors.push('pageerror ' + String(e).slice(0, 160)));
await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
await page.fill('input[type=email]', 'rep2.crmtest@example.com');
await page.fill('input[type=password]', 'TestPass123!');
await page.click('button[type=submit]');
await page.waitForURL('**/overview', { timeout: 40000 });
const role = await page.evaluate(() => {
  const raw = Object.keys(localStorage).find((k) => k.includes('auth-token'));
  if (!raw) return 'no session';
  const s = JSON.parse(localStorage.getItem(raw));
  return s?.user?.app_metadata?.tenant_role ?? 'no role';
});
await page.goto(BASE + '/leads/' + LEAD, { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);
const card = page.locator('section', { hasText: 'سجل المتابعات والأنشطة على الليد' });
out.steps.push({
  step: 'viewer',
  role,
  composers: await page.getByPlaceholder('اكتب ملاحظة للفريق…').count(),
  sendButtons: await page.getByRole('button', { name: 'إرسال' }).count(),
  entries: await card.locator('li').allInnerTexts(),
});
await page.screenshot({ path: '/downloads/shots/viewer-lead-390.png', fullPage: true });
await browser.close();
console.log(JSON.stringify(out, null, 1));
