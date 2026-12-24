import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import { orSearch, rangeFor, type Page, type SortDir } from '../../lib/paging';
import type {
  PurchaseOrder,
  PurchaseOrderInput,
  PurchaseOrderLine,
  PurchaseOrderStatus,
  StockAdjustmentInput,
  StockItem,
  StockItemInput,
  StockItemWithStock,
  StockMovement,
} from './types';

const LIST_LIMIT = 500;

export const STOCK_SORTS = [
  'name',
  'code',
  'on_hand_milli',
  'cost_price_minor',
  'sale_price_minor',
] as const;
export type StockSort = (typeof STOCK_SORTS)[number];

export type StockTab = 'all' | 'low' | 'out';

export interface StockListParams {
  page: number;
  pageSize: number;
  sort: StockSort;
  dir: SortDir;
  search: string;
  tab: StockTab;
}

/** One page of stock items, with the ledger sum the view computes, ordered by the database. */
export async function listStockItemsPage(
  params: StockListParams
): Promise<Page<StockItemWithStock>> {
  let query = supabase.from('stock_items_with_stock').select('*', { count: 'exact' });
  if (params.tab === 'out') query = query.lte('on_hand_milli', 0);
  // The chain's rule: "low" is the reorder list — everything at or under its minimum, the
  // empty shelves included, which is the same set the header counts. "out" narrows it to the
  // items at zero. The view's is_low_stock is exactly on_hand <= reorder_level.
  if (params.tab === 'low') query = query.eq('is_low_stock', true);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['code', 'name', 'category'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

export interface InventoryTotals {
  itemCount: number;
  activeCount: number;
  lowCount: number;
  outCount: number;
  stockValueMinor: number;
}

export async function inventoryTotals(): Promise<InventoryTotals> {
  return callRpc<InventoryTotals>('inventory_totals', {});
}

/** Tab counters from the server's own count, so the tabs do not depend on the totals function. */
export async function countStockByTab(): Promise<Record<StockTab, number>> {
  const head = () =>
    supabase.from('stock_items_with_stock').select('id', { count: 'exact', head: true });
  const [all, out] = await Promise.all([head(), head().lte('on_hand_milli', 0)]);
  if (all.error) throw all.error;
  if (out.error) throw out.error;
  // "low" is the view's own flag: on hand at or under the reorder level, empty shelves included.
  const low = await supabase
    .from('stock_items_with_stock')
    .select('id', { count: 'exact', head: true })
    .eq('is_low_stock', true);
  if (low.error) throw low.error;
  return { all: all.count ?? 0, low: low.count ?? 0, out: out.count ?? 0 };
}
const MOVEMENT_LIMIT = 300;

export async function listStockItems(): Promise<StockItemWithStock[]> {
  const { data, error } = await supabase
    .from('stock_items_with_stock')
    .select('*')
    .order('name', { ascending: true })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return data;
}

export async function getStockItem(id: string): Promise<StockItemWithStock | null> {
  const { data, error } = await supabase
    .from('stock_items_with_stock')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** The ledger, newest first. It is the only record of what moved. */
export async function listStockMovements(stockItemId: string): Promise<StockMovement[]> {
  const { data, error } = await supabase
    .from('stock_movements')
    .select('*')
    .eq('stock_item_id', stockItemId)
    .order('occurred_at', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(MOVEMENT_LIMIT);
  if (error) throw error;
  return data;
}

export async function createStockItem(input: StockItemInput): Promise<StockItem> {
  const { data, error } = await supabase.from('stock_items').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateStockItem(id: string, input: StockItemInput): Promise<StockItem> {
  const { data, error } = await supabase
    .from('stock_items')
    .update(input)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

/**
 * A correction is a movement, never an edit of a number: the quantity on hand is the sum of
 * these rows, so the only way to change it is to write down why.
 */
export async function adjustStock(input: StockAdjustmentInput): Promise<StockMovement> {
  const { data, error } = await supabase
    .from('stock_movements')
    .insert({
      stock_item_id: input.stock_item_id,
      kind: 'adjustment',
      quantity_milli: input.quantity_milli,
      reason: input.reason.trim(),
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function listPurchaseOrders(): Promise<PurchaseOrder[]> {
  const { data, error } = await supabase
    .from('purchase_orders')
    .select('*')
    .order('order_date', { ascending: false })
    .order('serial_no', { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return data;
}

export const PO_SORTS = ['order_date', 'expected_date', 'subtotal_minor', 'number'] as const;
export type PurchaseOrderSort = (typeof PO_SORTS)[number];

export type PurchaseOrderTab = 'all' | PurchaseOrderStatus;

/** A purchase order with the supplier company name the database joined in. */
export type PurchaseOrderListRow = PurchaseOrder & {
  supplier: { name: string } | null;
};

export interface PurchaseOrderListParams {
  page: number;
  pageSize: number;
  sort: PurchaseOrderSort;
  dir: SortDir;
  search: string;
  tab: PurchaseOrderTab;
}

export async function listPurchaseOrdersPage(
  params: PurchaseOrderListParams
): Promise<Page<PurchaseOrderListRow>> {
  let query = supabase
    .from('purchase_orders')
    .select('*, supplier:companies(name)', { count: 'exact' });
  if (params.tab !== 'all') query = query.eq('status', params.tab);
  const term = params.search.trim();
  if (term) query = query.or(orSearch(['number', 'supplier_name'], term));
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await query
    .order(params.sort, { ascending: params.dir === 'asc', nullsFirst: false })
    .order('id', { ascending: true })
    .range(from, to);
  if (error) throw error;
  return { rows: (data ?? []) as PurchaseOrderListRow[], total: count ?? 0 };
}

export interface PurchaseOrderTotals {
  total: number;
  draftCount: number;
  approvedCount: number;
  receivedCount: number;
  cancelledCount: number;
  receivedValueMinor: number;
  pendingValueMinor: number;
}

export async function purchaseOrderTotals(): Promise<PurchaseOrderTotals> {
  return callRpc<PurchaseOrderTotals>('purchase_order_totals', {});
}

/** Tab counters from head counts, correct before and after the totals function is applied. */
export async function countPurchaseOrdersByTab(): Promise<Record<PurchaseOrderTab, number>> {
  const statuses: PurchaseOrderStatus[] = ['draft', 'approved', 'received', 'cancelled'];
  const head = () => supabase.from('purchase_orders').select('id', { count: 'exact', head: true });
  const results = await Promise.all([
    head(),
    ...statuses.map((status) => head().eq('status', status)),
  ]);
  for (const result of results) if (result.error) throw result.error;
  const counts: Record<string, number> = { all: results[0]?.count ?? 0 };
  statuses.forEach((status, index) => {
    counts[status] = results[index + 1]?.count ?? 0;
  });
  return counts as Record<PurchaseOrderTab, number>;
}

export async function getPurchaseOrder(id: string): Promise<PurchaseOrder | null> {
  const { data, error } = await supabase
    .from('purchase_orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function listPurchaseOrderLines(orderId: string): Promise<PurchaseOrderLine[]> {
  const { data, error } = await supabase
    .from('purchase_order_lines')
    .select('*')
    .eq('purchase_order_id', orderId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data;
}

function lineRows(orderId: string, input: PurchaseOrderInput) {
  return input.lines.map((line, index) => ({
    purchase_order_id: orderId,
    stock_item_id: line.stock_item_id,
    quantity_milli: line.quantity_milli,
    unit_cost_minor: line.unit_cost_minor,
    position: (index + 1) * 10,
  }));
}

function headerPatch(input: PurchaseOrderInput) {
  return {
    supplier_company_id: input.supplier_company_id,
    supplier_name: input.supplier_company_id ? '' : input.supplier_name.trim(),
    order_date: input.order_date,
    expected_date: input.expected_date,
    notes: input.notes?.trim() || null,
  };
}

/**
 * The order is written header first and then its lines, because a line needs the order's
 * id. A failed line set takes the header with it rather than leaving a numbered order with
 * no content.
 */
export async function createPurchaseOrder(input: PurchaseOrderInput): Promise<PurchaseOrder> {
  const { data: created, error: headerError } = await supabase
    .from('purchase_orders')
    .insert(headerPatch(input))
    .select('*')
    .single();
  if (headerError) throw headerError;

  const rows = lineRows(created.id, input);
  if (rows.length > 0) {
    const { error: linesError } = await supabase.from('purchase_order_lines').insert(rows);
    if (linesError) {
      await supabase.from('purchase_orders').delete().eq('id', created.id);
      throw linesError;
    }
  }

  const saved = await getPurchaseOrder(created.id);
  if (!saved) throw new Error('purchase_order_not_found');
  return saved;
}

/** Replace the header and the whole line set. The database refuses this once approved. */
export async function updatePurchaseOrder(
  id: string,
  input: PurchaseOrderInput
): Promise<PurchaseOrder> {
  const { error: headerError } = await supabase
    .from('purchase_orders')
    .update(headerPatch(input))
    .eq('id', id);
  if (headerError) throw headerError;

  const { error: clearError } = await supabase
    .from('purchase_order_lines')
    .delete()
    .eq('purchase_order_id', id);
  if (clearError) throw clearError;

  const rows = lineRows(id, input);
  if (rows.length > 0) {
    const { error: linesError } = await supabase.from('purchase_order_lines').insert(rows);
    if (linesError) throw linesError;
  }

  const saved = await getPurchaseOrder(id);
  if (!saved) throw new Error('purchase_order_not_found');
  return saved;
}

export async function setPurchaseOrderStatus(
  id: string,
  status: PurchaseOrderStatus
): Promise<PurchaseOrder> {
  const { data, error } = await supabase
    .from('purchase_orders')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

/**
 * Receiving goes through the database function, which locks the order, refuses a second
 * receive, and lets the status change write the stock movements once.
 */
export async function receivePurchaseOrder(id: string): Promise<PurchaseOrder> {
  const { data, error } = await supabase.rpc('receive_purchase_order', {
    p_purchase_order_id: id,
  });
  if (error) throw error;
  return data;
}

export async function deletePurchaseOrder(id: string): Promise<void> {
  // The lines carry a before-delete trigger that looks up their order and refuses when it
  // cannot see one, so deleting the order first makes the cascade raise
  // purchase_order_not_found (23503) and the order survives with no error the screen can
  // show. The lines go first, while the order is still there and still a draft, and the
  // order goes after them.
  const { error: linesError } = await supabase
    .from('purchase_order_lines')
    .delete()
    .eq('purchase_order_id', id);
  if (linesError) throw linesError;

  const { error } = await supabase.from('purchase_orders').delete().eq('id', id);
  if (error) throw error;
}
