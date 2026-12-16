import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adjustStock,
  createPurchaseOrder,
  createStockItem,
  deletePurchaseOrder,
  receivePurchaseOrder,
  setPurchaseOrderStatus,
  updatePurchaseOrder,
  updateStockItem,
} from './api';
import { inventoryKeys, purchaseOrdersKeys } from './queries';
import type {
  PurchaseOrderInput,
  PurchaseOrderStatus,
  StockAdjustmentInput,
  StockItemInput,
} from './types';

export function useCreateStockItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StockItemInput) => createStockItem(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.items });
    },
  });
}

export function useUpdateStockItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: StockItemInput }) =>
      updateStockItem(id, input),
    onSuccess: (item) => {
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.items });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.item(item.id) });
    },
  });
}

export function useAdjustStockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StockAdjustmentInput) => adjustStock(input),
    onSuccess: (movement) => {
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.items });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.item(movement.stock_item_id) });
      void queryClient.invalidateQueries({
        queryKey: inventoryKeys.movements(movement.stock_item_id),
      });
    },
  });
}

export function useCreatePurchaseOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PurchaseOrderInput) => createPurchaseOrder(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.all });
    },
  });
}

export function useUpdatePurchaseOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PurchaseOrderInput }) =>
      updatePurchaseOrder(id, input),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.all });
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.detail(order.id) });
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.lines(order.id) });
    },
  });
}

export function usePurchaseOrderStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PurchaseOrderStatus }) =>
      setPurchaseOrderStatus(id, status),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.all });
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.detail(order.id) });
    },
  });
}

export function useReceivePurchaseOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => receivePurchaseOrder(id),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.all });
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.detail(order.id) });
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.lines(order.id) });
      void queryClient.invalidateQueries({ queryKey: inventoryKeys.items });
    },
  });
}

export function useDeletePurchaseOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePurchaseOrder(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrdersKeys.all });
    },
  });
}
