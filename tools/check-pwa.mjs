/**
 * The installable-app checks, on the production build in a real browser.
 *
 * Four things have to be true, and each is asserted rather than assumed:
 *  1. The manifest is served and every icon it names is a real PNG at the size it claims.
 *  2. The service worker installs, controls the page, and keeps one versioned cache holding
 *     the shell and the bundle its index points at.
 *  3. With the network cut, the shell still opens.
 *  4. A new build is picked up: the page gets the new index.html from the network, the deleted
 *     bundle it used to point at is never requested, nothing 404s, and the old cache is retired
 *     once the new worker takes over. That is the failure that cost the owner an hour tonight:
 *     a cached index pointing at a bundle the deploy had deleted.
 *
 * Run with `node tools/check-pwa.mjs` against a `dist/` that `npm run build` produced. The last
 * step rewrites `dist/` to act out a deploy and rebuilds it cleanly at the end.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'https://fgrckbfvpztxfjlycdwi.supabase.co';
const SUPABASE_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_RIqnAxl7-Yq6VUTQdJaMOg_Ra1Bc59a';
const destination = process.env.SHOT_DIR ?? '/downloads/rawafed-pwa-shots';
await mkdir(destination, { recursive: true });

const indexScript = (html) => (html.match(/src="(\/assets\/index-[^"]+\.js)"/) ?? [])[1] ?? null;
const swVersion = (sw) => (sw.match(/const VERSION = '([^']+)'/) ?? [])[1] ?? null;

function build() {
  execFileSync('npx', ['vite', 'build'], {
    env: {
      ...process.env,
      VITE_SUPABASE_URL: SUPABASE_URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: SUPABASE_KEY,
    },
    stdio: 'pipe',
  });
}

const firstIndex = indexScript(await readFile('dist/index.html', 'utf8'));
const firstVersion = swVersion(await readFile('dist/sw.js', 'utf8'));
assert.ok(firstIndex, 'dist/index.html names a bundle');
assert.ok(firstVersion, 'dist/sw.js names a version');
console.log(`build under test: ${firstIndex} (worker ${firstVersion})`);

const server = await preview({ preview: { host: '127.0.0.1', port: 4188, strictPort: true } });
const origin = 'http://127.0.0.1:4188';
const browser = await chromium.launch({ args: ['--no-sandbox'] });

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  });
  const page = await context.newPage();
  const pageErrors = [];
  const statuses = [];
  const requested = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => requested.push(request.url()));
  page.on('response', (response) => {
    if (response.url().startsWith(origin)) statuses.push([response.url(), response.status()]);
  });

  await page.goto(`${origin}/login`);
  const manifest = await page.evaluate(async () => {
    const response = await fetch('/manifest.webmanifest');
    return { status: response.status, body: await response.json() };
  });
  assert.equal(manifest.status, 200);
  const app = manifest.body;
  assert.equal(app.lang, 'ar');
  assert.equal(app.dir, 'rtl');
  assert.equal(app.display, 'standalone');
  assert.equal(app.start_url, '/overview');
  assert.ok(app.name.includes('رَوافد'));
  assert.ok(app.short_name.length <= 12, 'a short name a launcher can print');
  assert.ok(app.background_color && app.theme_color);

  for (const icon of app.icons) {
    const size = Number(icon.sizes.split('x')[0]);
    const probe = await page.evaluate(async (src) => {
      const response = await fetch(src);
      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob);
      return {
        status: response.status,
        type: blob.type,
        width: bitmap.width,
        height: bitmap.height,
      };
    }, icon.src);
    assert.equal(probe.status, 200, `${icon.src} is served`);
    assert.equal(probe.type, 'image/png', `${icon.src} is a PNG`);
    assert.equal(probe.width, size, `${icon.src} is ${size} wide`);
    assert.equal(probe.height, size, `${icon.src} is ${size} tall`);
  }
  assert.ok(
    app.icons.some((icon) => icon.purpose === 'maskable'),
    'one icon is maskable'
  );
  console.log(`manifest ok: ${app.icons.length} icons, each the size it claims`);

  // The worker installs on load and takes control.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  assert.equal(controlled, true, 'the page is controlled by the worker');
  const cachesAfterInstall = await page.evaluate(() => caches.keys());
  assert.deepEqual(
    cachesAfterInstall,
    [`rawafed-${firstVersion}`],
    'one versioned cache, named after this build'
  );
  const cachedEntries = await page.evaluate(async (name) => {
    const cache = await caches.open(name);
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  }, cachesAfterInstall[0]);
  assert.ok(cachedEntries.includes('/index.html'), 'the shell index is precached');
  assert.ok(cachedEntries.includes(firstIndex), 'the bundle that index points at is precached');
  console.log(`worker ok: ${cachedEntries.length} files precached in ${cachesAfterInstall[0]}`);

  // The network goes away; the shell still opens.
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { name: 'تسجيل الدخول' }).waitFor({ timeout: 15000 });
  const offlineWidth = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
    dir: document.documentElement.dir,
  }));
  assert.deepEqual(offlineWidth, { client: 390, scroll: 390, dir: 'rtl' });
  await page.screenshot({
    path: `${destination}/pwa-offline-shell-390.png`,
    animations: 'disabled',
  });
  console.log('offline ok: the shell opened with no network, no overflow, RTL');
  await context.setOffline(false);

  // Act out a deploy: a new bundle name, the old bundle deleted, a new index and a new worker.
  const oldBundle = firstIndex.replace('/assets/', '');
  const newBundle = 'index-NewBuild01.js';
  const secondVersion = 'newbuild01';
  const html = await readFile('dist/index.html', 'utf8');
  const worker = await readFile('dist/sw.js', 'utf8');
  await copyFile(`dist/assets/${oldBundle}`, `dist/assets/${newBundle}`);
  await writeFile('dist/index.html', html.replace(firstIndex, `/assets/${newBundle}`));
  await writeFile(
    'dist/sw.js',
    worker.replace(firstVersion, secondVersion).replaceAll(firstIndex, `/assets/${newBundle}`)
  );
  await unlink(`dist/assets/${oldBundle}`);

  statuses.length = 0;
  requested.length = 0;
  await page.reload();
  await page.getByRole('heading', { name: 'تسجيل الدخول' }).waitFor({ timeout: 15000 });
  const servedScript = await page.evaluate(
    () => document.querySelector('script[type="module"]')?.getAttribute('src') ?? ''
  );
  assert.equal(servedScript, `/assets/${newBundle}`, 'the page runs the new index, not the cache');
  assert.deepEqual(
    requested.filter((url) => url.endsWith(oldBundle)),
    [],
    'the deleted bundle was never requested'
  );
  assert.deepEqual(
    statuses.filter(([, status]) => status >= 400),
    [],
    'nothing 404s after the deploy'
  );
  console.log(`update ok: reloaded onto /assets/${newBundle}, no request for the deleted bundle`);

  // The new worker installs behind the open page, then waits: the app never swaps the code
  // under someone mid-form. It activates when the last page closes, which is the next cold
  // start of the installed app.
  let waiting = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    waiting = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return Boolean(registration?.waiting);
    });
    if (waiting) break;
    await page.waitForTimeout(250);
  }
  assert.equal(waiting, true, 'the new worker is installed and waiting');

  await page.close();
  const fresh = await context.newPage();
  await fresh.goto(`${origin}/login`);
  // Polled from here rather than with waitForFunction: the predicate is async, and a promise
  // handed to that API reads as true on the first frame.
  let finalCaches = [];
  for (let attempt = 0; attempt < 60; attempt += 1) {
    finalCaches = await fresh.evaluate(() => caches.keys());
    if (finalCaches.length === 1 && finalCaches[0] === `rawafed-${secondVersion}`) break;
    await fresh.waitForTimeout(500);
  }
  assert.deepEqual(finalCaches, [`rawafed-${secondVersion}`]);
  const newCacheEntries = await fresh.evaluate(async (name) => {
    const cache = await caches.open(name);
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  }, finalCaches[0]);
  assert.ok(
    newCacheEntries.includes(`/assets/${newBundle}`),
    'the new cache holds the bundle the new index points at'
  );
  assert.ok(!newCacheEntries.includes(firstIndex), "the old cache's bundle is gone with it");
  assert.deepEqual(pageErrors, []);
  console.log(`cache ok: ${finalCaches[0]} only, holding the new bundle`);
  await fresh.close();
  await context.close();
  console.log(`PASS. Screenshot: ${destination}/pwa-offline-shell-390.png`);
} finally {
  await browser.close();
  await server.close();
  // Put dist/ back to a real build of this tree.
  build();
}
