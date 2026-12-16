import { supabase } from '../../lib/supabase';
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
  const { error } = await supabase.from('purchase_orders').delete().eq('id', id);
  if (error) throw error;
}
