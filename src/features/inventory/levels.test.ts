import { describe, expect, it } from 'vitest';
import { movementBalances, needsReorder, stockLevel } from './levels';

describe('stockLevel', () => {
  it('flags an item with nothing on hand as out', () => {
    expect(stockLevel({ on_hand_milli: 0, reorder_level_milli: 5000 })).toBe('out');
    expect(stockLevel({ on_hand_milli: -1000, reorder_level_milli: 0 })).toBe('out');
  });

  it('flags an item at or under its reorder level as low', () => {
    expect(stockLevel({ on_hand_milli: 5000, reorder_level_milli: 5000 })).toBe('low');
    expect(stockLevel({ on_hand_milli: 1000, reorder_level_milli: 5000 })).toBe('low');
  });

  it('leaves an item above its reorder level alone', () => {
    expect(stockLevel({ on_hand_milli: 5001, reorder_level_milli: 5000 })).toBe('ok');
    expect(stockLevel({ on_hand_milli: 1, reorder_level_milli: 0 })).toBe('ok');
  });
});

describe('needsReorder', () => {
  it('counts the empty shelf and the shelf at its minimum as one list', () => {
    // The two items the inventory screen disagreed about: one empty, one at the minimum.
    expect(needsReorder({ on_hand_milli: 0, reorder_level_milli: 5000 })).toBe(true);
    expect(needsReorder({ on_hand_milli: 5000, reorder_level_milli: 5000 })).toBe(true);
    expect(needsReorder({ on_hand_milli: 6000, reorder_level_milli: 5000 })).toBe(false);
  });
});

describe('movementBalances', () => {
  it('walks the balances back from the quantity on hand', () => {
    // Newest first: +200 in, -500 out, +1000 in, starting from nothing.
    const balances = movementBalances(
      [{ quantity_milli: 200 }, { quantity_milli: -500 }, { quantity_milli: 1000 }],
      700
    );
    expect(balances).toEqual([700, 500, 1000]);
  });

  it('keeps a single movement in step with the derived quantity', () => {
    expect(movementBalances([{ quantity_milli: 1500 }], 1500)).toEqual([1500]);
    expect(movementBalances([], 0)).toEqual([]);
  });
});
