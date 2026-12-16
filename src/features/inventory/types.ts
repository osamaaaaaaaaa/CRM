import type { Database } from '../../types/database';

export type StockItem = Database['public']['Tables']['stock_items']['Row'];
export type StockItemWithStock = Database['public']['Views']['stock_items_with_stock']['Row'];
export type StockMovement = Database['public']['Tables']['stock_movements']['Row'];
export type PurchaseOrder = Database['public']['Tables']['purchase_orders']['Row'];
export type PurchaseOrderLine = Database['public']['Tables']['purchase_order_lines']['Row'];

export type StockMovementKind =
  'purchase_receipt' | 'invoice_issue' | 'invoice_return' | 'adjustment';

export type PurchaseOrderStatus = 'draft' | 'approved' | 'received' | 'cancelled';
export type StockLevel = 'ok' | 'low' | 'out';

/**
 * What the item editor collects. The quantity on hand is deliberately absent: it is the sum
 * of the movements, and no form can write it.
 */
export interface StockItemInput {
  code: string;
  name: string;
  unit: string;
  category: string | null;
  cost_price_minor: number;
  sale_price_minor: number;
  reorder_level_milli: number;
  is_active: boolean;
  notes: string | null;
}

/** A manual correction to the ledger, with the reason the ledger will keep. */
export interface StockAdjustmentInput {
  stock_item_id: string;
  /** Signed: positive puts stock in, negative takes it out. Never zero. */
  quantity_milli: number;
  reason: string;
}

export interface PurchaseOrderLineInput {
  stock_item_id: string;
  quantity_milli: number;
  unit_cost_minor: number;
}

export interface PurchaseOrderInput {
  supplier_company_id: string | null;
  supplier_name: string;
  order_date: string;
  expected_date: string | null;
  notes: string | null;
  lines: PurchaseOrderLineInput[];
}

export interface PurchaseOrderWithLines {
  order: PurchaseOrder;
  lines: PurchaseOrderLine[];
}
