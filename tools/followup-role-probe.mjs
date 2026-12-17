import { chromium } from '@playwright/test';
const BASE = 'http://127.0.0.1:4173';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
await page.fill('input[type=email]', 'rep2.crmtest@example.com');
await page.fill('input[type=password]', 'TestPass123!');
await page.click('button[type=submit]');
await page.waitForURL('**/overview', { timeout: 40000 });
const info = await page.evaluate(() => {
  const keys = Object.keys(localStorage);
  const tokenKey = keys.find((k) => k.includes('-auth-token'));
  let claims = null;
  if (tokenKey) {
    const raw = JSON.parse(localStorage.getItem(tokenKey));
    const jwt = raw?.access_token ?? '';
    try {
      claims = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    } catch (e) { claims = 'unreadable'; }
  }
  return { keys, tenant_role: claims?.app_metadata?.tenant_role ?? null, tenant_id: claims?.app_metadata?.tenant_id ?? null };
});
await page.goto(BASE + '/leads/ff6d4656-dbcc-49d3-a1b3-f2609bd662a4', { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);
info.composers = await page.getByPlaceholder('اكتب ملاحظة للفريق…').count();
console.log(JSON.stringify(info, null, 1));
await browser.close();
