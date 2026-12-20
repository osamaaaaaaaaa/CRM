import { describe, expect, it } from 'vitest';
import { countPhrase } from './plural';

const forms = { one: 'صفقة واحدة', two: 'صفقتين', few: '{count} صفقات', many: '{count} صفقة' };

describe('countPhrase', () => {
  it('uses the singular, the dual, the plural, then the singular again', () => {
    expect(countPhrase(1, forms)).toBe('صفقة واحدة');
    expect(countPhrase(2, forms)).toBe('صفقتين');
    expect(countPhrase(4, forms)).toBe('4 صفقات');
    expect(countPhrase(10, forms)).toBe('10 صفقات');
    expect(countPhrase(11, forms)).toBe('11 صفقة');
    expect(countPhrase(120, forms)).toBe('120 صفقة');
  });

  it('never prints a negative or a fraction', () => {
    expect(countPhrase(0, forms)).toBe('0 صفقة');
    expect(countPhrase(-3, forms)).toBe('0 صفقة');
    expect(countPhrase(2.7, forms)).toBe('صفقتين');
  });
});
