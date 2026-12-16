import { chromium } from 'playwright';

const browser = await chromium.launch();
const errors = [];

async function shoot(name, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${name}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${name}: ${String(e)}`));
  await page.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    height: document.body.scrollHeight,
  }));
  await page.screenshot({ path: `/downloads/landing-${name}-hero.png` });
  await page.screenshot({ path: `/downloads/landing-${name}-full.png`, fullPage: true });
  for (const [key, selector] of [
    ['features', '#features'],
    ['how', '#how'],
    ['pricing', '#pricing'],
    ['faq', '#faq'],
    ['footer', 'footer'],
  ]) {
    const el = await page.$(selector);
    if (el) await el.screenshot({ path: `/downloads/landing-${name}-${key}.png` });
  }
  console.log(name, JSON.stringify(metrics));
  await ctx.close();
}

await shoot('desktop', 1440, 900);
await shoot('mobile', 390, 844);
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
