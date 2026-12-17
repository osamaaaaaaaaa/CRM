import { useQuery } from '@tanstack/react-query';
import { useServerPage } from '../table/queries';
import {
  countPurchaseOrdersByTab,
  countStockByTab,
  getPurchaseOrder,
  inventoryTotals,
  listStockItemsPage,
  purchaseOrderTotals,
  listPurchaseOrdersPage,
  type PurchaseOrderListParams,
  type StockListParams,
  getStockItem,
  listPurchaseOrderLines,
  listPurchaseOrders,
  listStockItems,
  listStockMovements,
} from './api';

export const inventoryKeys = {
  items: ['inventory', 'items'] as const,
  item: (id: string) => ['inventory', 'items', id] as const,
  movements: (id: string) => ['inventory', 'items', id, 'movements'] as const,
};

export const purchaseOrdersKeys = {
  all: ['purchase-orders'] as const,
  detail: (id: string) => ['purchase-orders', id] as const,
  lines: (id: string) => ['purchase-orders', id, 'lines'] as const,
};

export function useStockItemsQuery() {
  return useQuery({ queryKey: inventoryKeys.items, queryFn: listStockItems });
}

export function useStockItemsPageQuery(params: StockListParams) {
  return useServerPage(['inventory', 'items', 'page', params], () => listStockItemsPage(params));
}

export function useStockTabCountsQuery() {
  return useQuery({ queryKey: ['inventory', 'items', 'tab_counts'], queryFn: countStockByTab });
}

export function useInventoryTotalsQuery() {
  return useQuery({ queryKey: ['inventory', 'totals'], queryFn: inventoryTotals });
}

export function usePurchaseOrdersPageQuery(params: PurchaseOrderListParams) {
  return useServerPage(['purchase-orders', 'page', params], () => listPurchaseOrdersPage(params));
}

export function usePurchaseOrderTabCountsQuery() {
  return useQuery({
    queryKey: ['purchase-orders', 'tab_counts'],
    queryFn: countPurchaseOrdersByTab,
  });
}

export function usePurchaseOrderTotalsQuery() {
  return useQuery({ queryKey: ['purchase-orders', 'totals'], queryFn: purchaseOrderTotals });
}

export function useStockItemQuery(id: string | undefined) {
  return useQuery({
    queryKey: inventoryKeys.item(id ?? ''),
    queryFn: () => getStockItem(id ?? ''),
    enabled: Boolean(id),
  });
}

export function useStockMovementsQuery(id: string | undefined) {
  return useQuery({
    queryKey: inventoryKeys.movements(id ?? ''),
    queryFn: () => listStockMovements(id ?? ''),
    enabled: Boolean(id),
  });
}

export function usePurchaseOrdersQuery() {
  return useQuery({ queryKey: purchaseOrdersKeys.all, queryFn: listPurchaseOrders });
}

export function usePurchaseOrderQuery(id: string | undefined) {
  return useQuery({
    queryKey: purchaseOrdersKeys.detail(id ?? ''),
    queryFn: () => getPurchaseOrder(id ?? ''),
    enabled: Boolean(id),
  });
}

export function usePurchaseOrderLinesQuery(id: string | undefined) {
  return useQuery({
    queryKey: purchaseOrdersKeys.lines(id ?? ''),
    queryFn: () => listPurchaseOrderLines(id ?? ''),
    enabled: Boolean(id),
  });
}
