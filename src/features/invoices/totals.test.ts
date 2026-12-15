import { describe, expect, it } from 'vitest';
import {
  computeInvoiceTotals,
  formatQuantity,
  lineTotalMinor,
  minorToDecimalString,
  parseQuantityToMilli,
  quantityMilliToInput,
  roundHalfUp,
  vatMinorForBase,
} from './totals';

describe('roundHalfUp', () => {
  it('rounds exactly half up and never below half down', () => {
    expect(roundHalfUp(5, 10)).toBe(1);
    expect(roundHalfUp(4, 10)).toBe(0);
    expect(roundHalfUp(15, 10)).toBe(2);
    expect(roundHalfUp(0, 10)).toBe(0);
  });

  it('returns zero for a nonsense denominator', () => {
    expect(roundHalfUp(10, 0)).toBe(0);
  });
});

describe('lineTotalMinor', () => {
  it('multiplies whole quantities exactly', () => {
    expect(lineTotalMinor(100000, 1000)).toBe(100000);
    expect(lineTotalMinor(333, 3000)).toBe(999);
  });

  it('rounds a fractional quantity half up', () => {
    expect(lineTotalMinor(1001, 1500)).toBe(1502);
    expect(lineTotalMinor(999, 500)).toBe(500);
    expect(lineTotalMinor(1, 500)).toBe(1);
    expect(lineTotalMinor(1, 400)).toBe(0);
  });

  it('never returns a negative line total', () => {
    expect(lineTotalMinor(-500, 1000)).toBe(0);
  });
});

describe('vatMinorForBase', () => {
  it('computes 14% of a round base', () => {
    expect(vatMinorForBase(100000, 1400)).toBe(14000);
  });

  it('rounds half a piastre up', () => {
    expect(vatMinorForBase(25, 1400)).toBe(4);
    expect(vatMinorForBase(1835, 1400)).toBe(257);
  });

  it('returns zero when the rate is zero', () => {
    expect(vatMinorForBase(5000, 0)).toBe(0);
  });
});

describe('computeInvoiceTotals', () => {
  it('sums the lines, then applies the discount before VAT', () => {
    const totals = computeInvoiceTotals(
      [
        { quantity_milli: 1500, unit_price_minor: 1001 },
        { quantity_milli: 1000, unit_price_minor: 333 },
      ],
      100,
      1400
    );

    expect(totals).toEqual({
      subtotalMinor: 1835,
      discountMinor: 100,
      vatMinor: 243,
      totalMinor: 1978,
    });
  });

  it('caps a discount at the subtotal instead of going negative', () => {
    const totals = computeInvoiceTotals(
      [{ quantity_milli: 1000, unit_price_minor: 25 }],
      5000,
      1400
    );

    expect(totals).toEqual({
      subtotalMinor: 25,
      discountMinor: 25,
      vatMinor: 0,
      totalMinor: 0,
    });
  });

  it('is all zeros with no lines', () => {
    expect(computeInvoiceTotals([], 500, 1400)).toEqual({
      subtotalMinor: 0,
      discountMinor: 0,
      vatMinor: 0,
      totalMinor: 0,
    });
  });

  it('stays exact on a large invoice', () => {
    const totals = computeInvoiceTotals(
      [{ quantity_milli: 1234, unit_price_minor: 9999999 }],
      0,
      1400
    );

    expect(totals.subtotalMinor).toBe(12339999);
    expect(totals.vatMinor).toBe(1727600);
    expect(totals.totalMinor).toBe(14067599);
    expect(Number.isSafeInteger(totals.totalMinor)).toBe(true);
  });
});

describe('parseQuantityToMilli', () => {
  it('reads a plain number as whole units', () => {
    expect(parseQuantityToMilli('2')).toBe(2000);
    expect(parseQuantityToMilli(' 2 ')).toBe(2000);
  });

  it('reads a decimal with a dot or a comma', () => {
    expect(parseQuantityToMilli('1.5')).toBe(1500);
    expect(parseQuantityToMilli('1,5')).toBe(1500);
    expect(parseQuantityToMilli('0.25')).toBe(250);
  });

  it('reads Arabic-Indic digits and the Arabic decimal separator', () => {
    expect(parseQuantityToMilli('١٫٥')).toBe(1500);
    expect(parseQuantityToMilli('٢')).toBe(2000);
  });

  it('rejects what is not a positive quantity', () => {
    expect(parseQuantityToMilli('')).toBeNull();
    expect(parseQuantityToMilli('0')).toBeNull();
    expect(parseQuantityToMilli('-3')).toBeNull();
    expect(parseQuantityToMilli('1.2345')).toBeNull();
    expect(parseQuantityToMilli('abc')).toBeNull();
  });
});

describe('quantity round trip', () => {
  it('formats back what it parsed', () => {
    for (const input of ['1', '1.5', '0.25', '12.125']) {
      const milli = parseQuantityToMilli(input);
      expect(milli).not.toBeNull();
      expect(quantityMilliToInput(milli as number)).toBe(input);
    }
  });

  it('shows a reader-friendly quantity', () => {
    expect(formatQuantity(1500)).toBe('1.5');
    expect(formatQuantity(1000)).toBe('1');
  });
});

describe('minorToDecimalString', () => {
  it('writes piastres as an exact two-decimal string', () => {
    expect(minorToDecimalString(0)).toBe('0.00');
    expect(minorToDecimalString(5)).toBe('0.05');
    expect(minorToDecimalString(123456)).toBe('1234.56');
    expect(minorToDecimalString(-250)).toBe('-2.50');
  });
});
