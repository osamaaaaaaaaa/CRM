import type { Plugin } from 'vite';
import { serviceWorkerSource } from './sw-source.ts';

/** The icons the manifest names, copied straight out of `public/`. */
const ICONS = [
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon-180.png',
];

/**
 * A stable short fingerprint of a build, without reaching for Node's crypto: the file names
 * already carry their own content hashes, so hashing the list of names is enough to tell two
 * builds apart.
 */
function fingerprint(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Writes `dist/sw.js` with the file names this build actually emitted.
 *
 * The list has to come from the build, not from a hand-kept constant: the bundle name carries a
 * hash, so a stale list would precache a file this deploy did not emit, and the app would open
 * offline to a page pointing at nothing. The version is a fingerprint of the same names, which
 * is what makes the next build's cache a different cache and retires the old one on activate.
 */
export function serviceWorkerPlugin(): Plugin {
  return {
    name: 'rawafed-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const emitted = Object.keys(bundle).sort();
      const shell = [
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/logo.png',
        '/logo.svg',
        ...ICONS,
        ...emitted.filter((file) => /\.(js|css|woff2?)$/.test(file)).map((file) => `/${file}`),
      ];
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: serviceWorkerSource(fingerprint(emitted.join('|')), shell),
      });
    },
  };
}
