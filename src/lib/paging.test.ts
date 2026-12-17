import { describe, expect, it } from 'vitest';
import {
  PAGE_SIZES,
  clampPage,
  isPageSize,
  likeTerm,
  orSearch,
  pageCount,
  pageWindow,
  rangeFor,
  rangeLabel,
  sanitizeSearch,
} from './paging';

describe('rangeFor', () => {
  it('turns a page number into an inclusive range', () => {
    expect(rangeFor(1, 25)).toEqual({ from: 0, to: 24 });
    expect(rangeFor(2, 25)).toEqual({ from: 25, to: 49 });
    expect(rangeFor(3, 100)).toEqual({ from: 200, to: 299 });
  });

  it('treats a missing or nonsensical page as the first one', () => {
    expect(rangeFor(0, 25)).toEqual({ from: 0, to: 24 });
    expect(rangeFor(Number.NaN, 25)).toEqual({ from: 0, to: 24 });
    expect(rangeFor(-4, 50)).toEqual({ from: 0, to: 49 });
  });
});

describe('pageCount', () => {
  it('rounds up and never reports zero pages', () => {
    expect(pageCount(0, 25)).toBe(1);
    expect(pageCount(1, 25)).toBe(1);
    expect(pageCount(25, 25)).toBe(1);
    expect(pageCount(26, 25)).toBe(2);
    expect(pageCount(1000, 25)).toBe(40);
  });
});

describe('clampPage', () => {
  it('keeps the page inside the list that came back', () => {
    expect(clampPage(5, 1000, 25)).toBe(5);
    expect(clampPage(9, 100, 25)).toBe(4);
    expect(clampPage(0, 100, 25)).toBe(1);
  });
});

describe('rangeLabel', () => {
  it('describes what is on screen out of the total', () => {
    expect(rangeLabel(1, 25, 1500)).toEqual({ from: 1, to: 25 });
    expect(rangeLabel(2, 25, 1500)).toEqual({ from: 26, to: 50 });
    expect(rangeLabel(60, 25, 1500)).toEqual({ from: 1476, to: 1500 });
  });

  it('never claims a row when the list is empty', () => {
    expect(rangeLabel(1, 25, 0)).toEqual({ from: 0, to: 0 });
  });

  it('clamps the last page to the total', () => {
    expect(rangeLabel(2, 25, 30)).toEqual({ from: 26, to: 30 });
  });
});

describe('pageWindow', () => {
  it('lists every page when there are few', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('collapses the gaps once the list is long', () => {
    expect(pageWindow(1, 40)).toEqual([1, 2, 3, 4, 5, 6, null, 40]);
    expect(pageWindow(20, 40)).toEqual([1, null, 18, 19, 20, 21, 22, null, 40]);
    expect(pageWindow(40, 40)).toEqual([1, null, 35, 36, 37, 38, 39, 40]);
  });
});

describe('sanitizeSearch', () => {
  it('strips the characters PostgREST reads as filter grammar', () => {
    expect(sanitizeSearch('a,b(c)*d%e"f\\g')).toBe('a b c d e f g');
  });

  it('collapses whitespace and caps the length', () => {
    expect(sanitizeSearch('  أحمد   علي  ')).toBe('أحمد علي');
    expect(sanitizeSearch('x'.repeat(200))).toHaveLength(80);
  });
});

describe('likeTerm', () => {
  it('wraps the term in wildcards', () => {
    expect(likeTerm('نور')).toBe('%نور%');
  });

  it('cannot inject a second branch into an or filter', () => {
    expect(likeTerm('a,id.not.is.null')).toBe('%a id.not.is.null%');
  });
});

describe('orSearch', () => {
  it('searches every column for the same term', () => {
    expect(orSearch(['name', 'phone'], 'سارة')).toBe('name.ilike.%سارة%,phone.ilike.%سارة%');
  });
});

describe('page sizes', () => {
  it('offers the three sizes the screens show', () => {
    expect([...PAGE_SIZES]).toEqual([25, 50, 100]);
  });

  it('rejects a size that is not on offer', () => {
    expect(isPageSize(25)).toBe(true);
    expect(isPageSize(30)).toBe(false);
  });
});
