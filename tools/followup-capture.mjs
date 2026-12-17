import { chromium } from '@playwright/test';
const BASE = 'http://127.0.0.1:4173';
const LEAD = 'ff6d4656-dbcc-49d3-a1b3-f2609bd662a4';
const DEAL = '260ffb94-9331-4dce-b881-a8bfb17260d8';
const CONTACT = '271ed9ed-a94a-4916-b704-7e3d8ddbf1e8';
const out = { shots: [], consoleErrors: [] };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

async function open(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ar-EG' });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') out.consoleErrors.push(String(m.text()).slice(0, 160)); });
  page.on('pageerror', (e) => out.consoleErrors.push('pageerror ' + String(e).slice(0, 160)));
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
  await page.fill('input[type=email]', 'crmtest1797339774064@example.com');
  await page.fill('input[type=password]', 'TestPass123!');
  await page.click('button[type=submit]');
  await page.waitForURL('**/overview', { timeout: 40000 });
  return { ctx, page };
}

for (const [width, height] of [[1440, 1000], [390, 900]]) {
  const { ctx, page } = await open(width, height);
  for (const [name, path] of [['lead', '/leads/' + LEAD], ['deal', '/deals/' + DEAL], ['contact', '/contacts/' + CONTACT], ['team', '/team']]) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    const file = `/downloads/shots/${name}-${width}.png`;
    await page.screenshot({ path: file, fullPage: true });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    out.shots.push({ file, over });
  }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
