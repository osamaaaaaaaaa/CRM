/**
 * The text of `dist/sw.js`, with this build's version and file list filled in.
 *
 * It lives in TypeScript beside the build so the worker is typechecked and reviewed like the
 * rest of the tree, and so no hand-kept list of file names can drift from what the build
 * emitted.
 *
 * Two rules in the worker, both learned from the failure that cost the owner an hour:
 *  1. A page is fetched from the network first. A cached index.html is the last resort, because
 *     an index that outlives its own bundle asks for a file the deploy has deleted.
 *  2. Every other file is served from the cache first, which is only safe because their names
 *     carry a content hash: a changed file is a different name, never the same name with new
 *     bytes. Other origins, and the edge functions, are never touched.
 */
export function serviceWorkerSource(version: string, shell: string[]): string {
  return `/* Generated at build time. The source is tools/pwa/sw-source.ts. */
const VERSION = '${version}';
const SHELL = ${JSON.stringify(shell, null, 2)};
const CACHE = 'rawafed-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // 'reload' bypasses the HTTP cache, so a new worker never precaches an old response.
      await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })()
  );
});

// A page may ask the waiting worker to take over. Nothing sends this yet; a later build can
// offer an update prompt without changing this file.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function freshIndex(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected) {
      await cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match('/index.html');
    return cached ?? Response.error();
  }
}

async function cachedFile(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/functions/')) return;

  event.respondWith(request.mode === 'navigate' ? freshIndex(request) : cachedFile(request));
});
`;
}
