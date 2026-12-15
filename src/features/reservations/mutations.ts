import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createUnitHold, expireUnitHolds, releaseUnitHold } from './api';
import { reservationsKeys } from './queries';

export function useCreateUnitHoldMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createUnitHold,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reservationsKeys.all });
    },
  });
}

export function useReleaseUnitHoldMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => releaseUnitHold(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reservationsKeys.all });
    },
  });
}

export function useExpireUnitHoldsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => expireUnitHolds(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reservationsKeys.all });
    },
  });
}
