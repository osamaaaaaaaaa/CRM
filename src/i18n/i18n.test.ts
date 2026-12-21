import { describe, expect, it } from 'vitest';
import { ar } from './ar';
import { en } from './en';
import { getLang, setLang, t } from './index';

const ARABIC = /[\u0600-\u06FF]/;
const PLACEHOLDER = /\{([a-zA-Z0-9_]+)\}/g;

function placeholders(value: string): string {
  return [...value.matchAll(PLACEHOLDER)]
    .map((match) => match[1])
    .sort()
    .join(',');
}

/** Every leaf of both dictionaries side by side, so nothing is checked by eye. */
function pairs(node: unknown, other: unknown, path: string): Array<[string, unknown, unknown]> {
  if (typeof node === 'string' || Array.isArray(node) || node === null) {
    return [[path, node, other]];
  }
  const rows: Array<[string, unknown, unknown]> = [];
  for (const key of Object.keys(node as Record<string, unknown>)) {
    rows.push(
      ...pairs(
        (node as Record<string, unknown>)[key],
        (other as Record<string, unknown> | undefined)?.[key],
        path ? `${path}.${key}` : key
      )
    );
  }
  return rows;
}

describe('the two dictionaries', () => {
  const rows = pairs(ar, en, '');

  it('have the same keys everywhere', () => {
    const missing = rows.filter(([, value, other]) => value !== undefined && other === undefined);
    expect(missing.map(([path]) => path)).toEqual([]);
  });

  it('have the same array lengths', () => {
    const mismatched = rows.filter(
      ([, value, other]) =>
        Array.isArray(value) && (!Array.isArray(other) || value.length !== other.length)
    );
    expect(mismatched.map(([path]) => path)).toEqual([]);
  });

  it('carry no Arabic left in the English copy', () => {
    // The switch label is written in its own script on purpose: in English mode it reads «العربية».
    const leaked = rows.filter(
      ([path, , other]) =>
        typeof other === 'string' && ARABIC.test(other) && !path.endsWith('switchToArabic')
    );
    expect(leaked.map(([path, , other]) => `${path}: ${String(other)}`)).toEqual([]);
  });

  it('keep every placeholder in the translation', () => {
    const broken = rows.filter(([, value, other]) => {
      if (typeof value !== 'string' || typeof other !== 'string') return false;
      return placeholders(value) !== placeholders(other);
    });
    expect(broken.map(([path]) => path)).toEqual([]);
  });

  it('hand the live binding the chosen language', () => {
    expect(getLang()).toBe('ar');
    setLang('en');
    expect(t.common.save).toBe('Save');
    setLang('ar');
    expect(t.common.save).toBe(ar.common.save);
  });
});
