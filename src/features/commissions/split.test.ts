import { describe, expect, it } from 'vitest';
import {
  bpToPercent,
  expectedCommissionMinor,
  formatRateBp,
  percentToBp,
  splitCommission,
} from './split';

describe('commission arithmetic', () => {
  it('computes 2.5% of a 5,000,000 EGP deal in piastres', () => {
    expect(expectedCommissionMinor(500000000, 250)).toBe(12500000);
  });

  it('rounds half up to the piastre, never through a float', () => {
    // 333,333 piastres at 2.5% = 8333.325 -> 8333
    expect(expectedCommissionMinor(333333, 250)).toBe(8333);
    // 20 piastres at 2.5% = 0.5 -> 1
    expect(expectedCommissionMinor(20, 250)).toBe(1);
  });

  it('splits 60/40 without losing a piastre', () => {
    const split = splitCommission(12500000, [
      { agentId: 'a', shareBp: 6000 },
      { agentId: 'b', shareBp: 4000 },
    ]);
    expect(split.map((share) => share.amountMinor)).toEqual([7500000, 5000000]);
    expect(split.reduce((sum, share) => sum + share.amountMinor, 0)).toBe(12500000);
  });

  it('gives the last share the rounding remainder on an odd commission', () => {
    const split = splitCommission(10000001, [
      { agentId: 'a', shareBp: 3333 },
      { agentId: 'b', shareBp: 3333 },
      { agentId: 'c', shareBp: 3334 },
    ]);
    expect(split.reduce((sum, share) => sum + share.amountMinor, 0)).toBe(10000001);
    expect(split[2]?.amountMinor).toBe(10000001 - split[0]!.amountMinor - split[1]!.amountMinor);
  });

  it('leaves a share of less than 100% partly unallocated', () => {
    const split = splitCommission(1000000, [{ agentId: 'a', shareBp: 6000 }]);
    expect(split).toEqual([{ agentId: 'a', shareBp: 6000, amountMinor: 600000 }]);
  });

  it('reads and writes a percentage in basis points', () => {
    expect(percentToBp('60')).toBe(6000);
    expect(percentToBp('33.33')).toBe(3333);
    expect(percentToBp('100')).toBe(10000);
    expect(percentToBp('100.01')).toBeNull();
    expect(percentToBp('-1')).toBeNull();
    expect(percentToBp('abc')).toBeNull();
    expect(bpToPercent(6000)).toBe('60');
    expect(bpToPercent(3333)).toBe('33.33');
    expect(formatRateBp(250)).toBe('2.5٪');
  });
});
