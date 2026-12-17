import type { StockLevel, StockItemWithStock } from './types';

/**
 * The low-stock reading the screens use, so the list, the detail page and the badge cannot
 * disagree about the same item.
 */
export function stockLevel(
  item: Pick<StockItemWithStock, 'on_hand_milli' | 'reorder_level_milli'>
): StockLevel {
  if (item.on_hand_milli <= 0) return 'out';
  if (item.on_hand_milli <= item.reorder_level_milli) return 'low';
  return 'ok';
}

/**
 * An item that needs reordering: at or under its reorder level, or with nothing left. The
 * header count and the "under the minimum" filter both ask this one question, so they cannot
 * print two different numbers for the same shelf.
 */
export function needsReorder(
  item: Pick<StockItemWithStock, 'on_hand_milli' | 'reorder_level_milli'>
): boolean {
  return stockLevel(item) !== 'ok';
}

/**
 * The balance after each movement, newest first, given the quantity on hand the ledger
 * currently sums to. The last row of the list carries the balance before the first one.
 */
export function movementBalances(
  movements: readonly { quantity_milli: number }[],
  onHandMilli: number
): number[] {
  const balances: number[] = [];
  let running = onHandMilli;
  for (const movement of movements) {
    balances.push(running);
    running -= movement.quantity_milli;
  }
  return balances;
}
