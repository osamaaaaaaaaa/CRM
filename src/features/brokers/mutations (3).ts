import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createBroker, deleteBroker, updateBroker } from './api';
import { brokersKeys } from './queries';
import type { BrokerInsert } from './types';

export function useCreateBrokerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BrokerInsert) => createBroker(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: brokersKeys.all });
    },
  });
}

export function useUpdateBrokerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<BrokerInsert> }) =>
      updateBroker(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: brokersKeys.all });
    },
  });
}

export function useDeleteBrokerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteBroker(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: brokersKeys.all });
    },
  });
}
