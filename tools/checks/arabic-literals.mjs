/**
 * Fails when Arabic copy appears outside the dictionary.
 *
 * `npm run lint` cannot catch this: an Arabic literal is valid TypeScript and renders fine in
 * Arabic. It only shows up as an untranslated string the day someone switches to English, which
 * is exactly the bug this check exists to prevent.
 *
 * The allow list is not a shrug. Each entry is a place where the Arabic is data or a lookup key
 * rather than copy, and the reason is written next to it.
 *
 * Usage: node tools/checks/arabic-literals.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ALLOWED = new Map([
  ['src/features/calls/types.ts', 'the stored call-tone values; the database holds these words'],
  ['src/features/calls/client.ts', 'validates the same stored tone values'],
  ['src/components/ui/Badge.tsx', 'colour maps keyed by the stored tone values'],
  ['src/components/calls/CallAnalysisCard.tsx', 'branches on the stored tone values'],
  ['src/features/leads/import/mapping.ts', 'Arabic letter folding and spreadsheet header aliases'],
  ['src/features/matching/rank.ts', 'Arabic letter folding for matching'],
  ['src/lib/normalize.ts', 'Arabic letter folding for search'],
  ['src/features/performance/weekly.ts', 'Arabic-Indic digit tables for reading numbers back'],
  ['src/features/invoices/api.ts', 'a reason string the database stores, not copy'],
  ['src/routes/platform/PlatformOverviewPage.tsx', 'a JSX comment, not a rendered string'],
  [
    'src/features/activities/voice.ts',
    'the speaker labels the transcriber emits; matched and removed, never shown',
  ],
  [
    'src/features/activities/voice.test.ts',
    'the exact strings the transcriber returns, asserted on',
  ],
]);

const ARABIC = /[\u0600-\u06FF]/;
const ROOT = process.cwd();

function files(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const offenders = [];
for (const full of [...files(join(ROOT, 'src')), ...files(join(ROOT, 'platform'))]) {
  const path = relative(ROOT, full).split('\\').join('/');
  if (path.startsWith('src/i18n/') || path.includes('.test.')) continue;
  if (ALLOWED.has(path)) continue;
  readFileSync(full, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
      if (trimmed.startsWith('{/*')) return;
      if (ARABIC.test(line)) offenders.push(`${path}:${index + 1} ${trimmed.slice(0, 90)}`);
    });
}

if (offenders.length) {
  console.error(`Arabic copy outside the dictionary (${offenders.length}):`);
  for (const line of offenders) console.error('  ' + line);
  process.exit(1);
}
console.log('No Arabic copy outside src/i18n.');
