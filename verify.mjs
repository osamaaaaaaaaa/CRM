import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const SEL =
  '.rw-btn, .rw-link, .rw-tabs button, .rw-toggle button, .rw-head__signin, .rw-nav a, .rw-foot a, .rw-close__links a';
const out = {};

const b = await chromium.launch({ channel: 'chrome' });
const p = await (
  await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
).newPage();
const errors = [];
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await p.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
await p.evaluate(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 500) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 140));
  }
  window.scrollTo(0, 0);
});
await p.waitForTimeout(800);

out.rects = await p.evaluate(
  (s) =>
    [...document.querySelectorAll(s)]
      .map((e) => {
        const r = e.getBoundingClientRect();
        return {
          text: (e.textContent || '').trim().slice(0, 24),
          cls: String(e.className),
          x: Math.round(r.x),
          y: Math.round(r.y + window.scrollY),
          w: Math.round(r.width),
          h: Math.round(r.height),
          color: getComputedStyle(e).color,
          bg: getComputedStyle(e).backgroundColor,
        };
      })
      .filter((e) => e.w > 0 && e.h > 0),
  SEL
);

const heights = [];
const fronts = [];
for (const id of ['call', 'pipeline', 'reps']) {
  await p.click(`#rw-tab-${id}`);
  await p.waitForTimeout(700);
  heights.push(await p.evaluate(() => document.body.scrollHeight));
  fronts.push(
    await p.evaluate(() =>
      (document.querySelector('.rw-sheet--front')?.textContent || '').trim().slice(0, 18)
    )
  );
}
out.tabs = {
  heights,
  fronts,
  stageBox: await p.evaluate(() => {
    const r = document.querySelector('.rw-stage').getBoundingClientRect();
    return [Math.round(r.y + window.scrollY), Math.round(r.height)];
  }),
};

await p.focus('#rw-tab-call');
await p.keyboard.press('ArrowLeft');
await p.waitForTimeout(200);
out.keyboard = await p.evaluate(() => ({
  focused: document.activeElement?.id,
  selected: [...document.querySelectorAll('.rw-tabs button')].map((b) =>
    b.getAttribute('aria-selected')
  ),
}));

await p.click('#rw-tab-call');
const row3 = p.locator('.rw-ledger__row').nth(2);
const before = await row3
  .locator('.rw-fact')
  .evaluate((e) => getComputedStyle(e).transform + ' | ' + getComputedStyle(e).boxShadow);
await row3.hover();
await p.waitForTimeout(400);
const after = await row3
  .locator('.rw-fact')
  .evaluate((e) => getComputedStyle(e).transform + ' | ' + getComputedStyle(e).boxShadow);
out.ledger = { before, after };

await p.locator('.rw-ledger__row').nth(0).focus();
await p.waitForTimeout(350);
out.ledgerFocus = await p.evaluate(
  () => getComputedStyle(document.querySelectorAll('.rw-fact')[0]).transform
);

await p.mouse.move(5, 5);
await p.locator('.rw-stream').nth(1).hover();
await p.waitForTimeout(300);
out.stream = await p.evaluate(() => ({
  hot: [...document.querySelectorAll('.rw-stream')].map((e) => e.getAttribute('data-hot')),
  wires: [...document.querySelectorAll('.rw-diagram__wires path')].map(
    (p) => p.getAttribute('class') || '-'
  ),
  figure: getComputedStyle(document.querySelectorAll('.rw-stream__n')[1]).color,
}));
await p.mouse.move(5, 5);

const amounts = () =>
  p.evaluate(() =>
    [...document.querySelectorAll('.rw-price__amount')].map((e) =>
      e.textContent.replace(/\s+/g, ' ').trim()
    )
  );
out.price = { month: await amounts() };
await p.click('.rw-toggle button:nth-child(2)');
await p.waitForTimeout(60);
out.price.anim = await p.evaluate(
  () => getComputedStyle(document.querySelector('.rw-price__amount')).animationName
);
await p.waitForTimeout(600);
out.price.year = await amounts();

const rm = await (
  await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
).newPage();
await rm.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
out.reduced = await rm.evaluate(() => ({
  deckAnim: getComputedStyle(document.querySelector('.rw-deck')).animationName,
  deckOpacity: getComputedStyle(document.querySelector('.rw-deck')).opacity,
  priceAnim: getComputedStyle(document.querySelector('.rw-price__amount')).animationName,
}));

out.errors = errors;
writeFileSync('/tmp/verify.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
