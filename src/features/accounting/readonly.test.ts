import { describe, expect, it } from 'vitest';

const RAW_SOURCES = import.meta.glob('./*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const WRITE_CALLS = [
  '.insert(',
  '.update(',
  '.upsert(',
  '.delete(',
  '.rpc(',
  'createInvoice',
  'updateInvoiceStatus',
];

const sources = Object.entries(RAW_SOURCES)
  .filter(([path]) => !path.endsWith('.test.ts'))
  .map(([path, text]) => ({ name: path.replace('./', ''), text }));

/**
 * The export is a report. If a later change gives it a write path, this suite fails before
 * anyone can run it against a tenant's real invoices.
 */
describe('the accounting export stays read-only', () => {
  it('finds the feature sources', () => {
    expect(sources.map((source) => source.name).sort()).toEqual([
      'api.ts',
      'build.ts',
      'files.ts',
      'queries.ts',
      'types.ts',
    ]);
  });

  it('never writes to a table', () => {
    for (const source of sources) {
      for (const call of WRITE_CALLS) {
        expect(
          source.text.includes(call),
          `${source.name} calls ${call}, and the export must not change a record`
        ).toBe(false);
      }
    }
  });

  it('reads with select and nothing else', () => {
    const api = sources.find((source) => source.name === 'api.ts');
    expect(api).toBeDefined();
    const selects = api?.text.match(/\.select\(/g) ?? [];
    expect(selects.length).toBe(3);
  });
});
