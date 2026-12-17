import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];

async function shoot(name, width, height, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    reducedMotion: opts.reduce ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${name}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${name}: ${String(e)}`));
  await page.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const full = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < full; y += Math.round(height * 0.6)) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(110);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);

  const report = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    height: document.body.scrollHeight,
    fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
    animGate: document.querySelector('.rw')?.classList.contains('rw-anim') ?? null,
    hiddenBlocks: [...document.querySelectorAll('[data-reveal]')].filter(
      (el) => getComputedStyle(el).opacity !== '1',
    ).length,
    totalBlocks: document.querySelectorAll('[data-reveal]').length,
    streams: [...document.querySelectorAll('.rw-stream__n')].map((el) => el.textContent.trim()),
    intent: document.querySelector('.rw-an__score b')?.textContent?.trim(),
    current: [...document.querySelectorAll('.rw-nav a.is-current')].map((a) => a.textContent),
  }));

  const suffix = opts.reduce ? 'reduced' : name;
  await page.screenshot({ path: `/downloads/rawafed-${suffix}-hero.png` });
  await page.screenshot({ path: `/downloads/rawafed-${suffix}-full.png`, fullPage: true });
  console.log(name, JSON.stringify(report));
  await ctx.close();
}

await shoot('desktop', 1440, 900);
await shoot('mobile', 390, 844);
await shoot('desktop', 1440, 900, { reduce: true });
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
