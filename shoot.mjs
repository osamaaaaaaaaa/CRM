import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE ?? 'http://localhost:5199';
const EMAIL = process.env.QA_EMAIL ?? 'qa.lists.lists@example.com';
const PASSWORD = process.env.QA_PASSWORD ?? 'Qa!Lists2026x';
const OUT = process.env.OUT ?? '/downloads/shots';
const width = Number(process.env.W ?? 1440);
const height = Number(process.env.H ?? 900);
const prefix = process.env.PREFIX ?? 'base';
const routes = process.argv.slice(2);

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height }, locale: 'ar-EG' });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300));
});
page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 300)));

await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
await page.fill('input[type=email]', EMAIL);
await page.fill('input[type=password]', PASSWORD);
await page.click('button[type=submit]');
await page.waitForURL(/\/overview/, { timeout: 30000 });
await page.waitForTimeout(1500);

const report = [];
for (const route of routes) {
  const [pathname, name] = route.split('=>');
  await page.goto(BASE + pathname, { waitUntil: 'networkidle' });
  await page.waitForTimeout(Number(process.env.WAIT ?? 1200));
  if (process.env.SCROLL) {
    await page.evaluate((y) => window.scrollTo(0, Number(y)), process.env.SCROLL);
    await page.waitForTimeout(500);
  }
  const metrics = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
    const scrollers = [];
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      const scrollable = /(auto|scroll)/.test(cs.overflowY + cs.overflowX);
      if (!scrollable) continue;
      const hasOverflow = el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2;
      if (!hasOverflow) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'html' || tag === 'body') continue;
      scrollers.push({
        tag,
        cls: (el.className || '').toString().slice(0, 120),
        dh: el.scrollHeight - el.clientHeight,
        dw: el.scrollWidth - el.clientWidth,
      });
    }
    return { docOverflow, scrollers, bodyText: document.body.innerText.slice(0, 400) };
  });
  const file = path.join(OUT, `${prefix}-${name ?? pathname.replace(/[^a-z0-9]+/gi, '-')}-${width}.png`);
  await page.screenshot({ path: file, fullPage: process.env.FULL === '1' });
  report.push({ route: pathname, file, docOverflow: metrics.docOverflow, scrollers: metrics.scrollers, text: metrics.bodyText.replace(/\n+/g, ' | ').slice(0, 200) });
}
console.log(JSON.stringify({ errors: errors.slice(0, 8), report }, null, 2));
await browser.close();
