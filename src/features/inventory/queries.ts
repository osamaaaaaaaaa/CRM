import { useQuery } from '@tanstack/react-query';
import {
  getPurchaseOrder,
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
