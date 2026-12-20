import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createCommission,
  saveCommissionShares,
  updateCommission,
  type CommissionInput,
} from './api';
import { commissionsKeys } from './queries';

function invalidateAll(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: commissionsKeys.all });
}

export function useCreateCommissionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CommissionInput) => createCommission(input),
    onSuccess: () => invalidateAll(queryClient),
  });
}

export function useUpdateCommissionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<CommissionInput> }) =>
      updateCommission(id, patch),
    onSuccess: () => invalidateAll(queryClient),
  });
}

export function useSaveCommissionSharesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      commissionId,
      shares,
    }: {
      commissionId: string;
      shares: readonly { agentId: string; shareBp: number }[];
    }) => saveCommissionShares(commissionId, shares),
    onSuccess: () => invalidateAll(queryClient),
  });
}
