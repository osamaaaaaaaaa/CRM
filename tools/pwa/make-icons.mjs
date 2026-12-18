import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

/**
 * Draws the home-screen icons from the brand mark itself.
 *
 * The mark's own background is a rounded square; on a home screen the launcher supplies the
 * shape, so the icons here are the mark's glyph on the brand colour, full bleed. The maskable
 * one is drawn smaller, inside the safe circle Android may cut to, so no part of the glyph is
 * ever clipped by a launcher's mask.
 *
 * Run with `node tools/pwa/make-icons.mjs`; it writes `public/icons/`.
 */
const BRAND = '#1E40AF';
const GLYPH = `
  <path d="M11 28V18.5C11 14.358 14.358 11 18.5 11H29V15.5H18.5C16.843 15.5 15.5 16.843 15.5 18.5V28H11Z" fill="#FFFFFF"/>
  <path d="M19.5 28V22C19.5 19.791 21.291 18 23.5 18H29V22.5H24V28H19.5Z" fill="#34D399"/>
  <circle cx="27" cy="26" r="2.2" fill="#FFFFFF"/>`;

const ICONS = [
  { name: 'icon-192.png', size: 192, scale: 0.62 },
  { name: 'icon-512.png', size: 512, scale: 0.62 },
  { name: 'icon-maskable-512.png', size: 512, scale: 0.46 },
  { name: 'apple-touch-icon-180.png', size: 180, scale: 0.62 },
];

const destination = new URL('../../public/icons/', import.meta.url);
await mkdir(destination, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  for (const icon of ICONS) {
    const page = await browser.newPage({
      viewport: { width: icon.size, height: icon.size },
      deviceScaleFactor: 1,
    });
    const drawn = Math.round(icon.size * icon.scale);
    await page.setContent(
      `<!doctype html><html><head><style>
         html,body{margin:0;padding:0;width:${icon.size}px;height:${icon.size}px;background:${BRAND};overflow:hidden}
         body{display:flex;align-items:center;justify-content:center}
       </style></head><body>
         <svg width="${drawn}" height="${drawn}" viewBox="0 0 40 40" fill="none"
              xmlns="http://www.w3.org/2000/svg" role="img" aria-label="رَوافد">${GLYPH}</svg>
       </body></html>`
    );
    await page.screenshot({
      path: new URL(icon.name, destination).pathname,
      omitBackground: false,
      animations: 'disabled',
    });
    console.log(`wrote public/icons/${icon.name} (${icon.size}px, glyph ${drawn}px)`);
    await page.close();
  }
} finally {
  await browser.close();
}
