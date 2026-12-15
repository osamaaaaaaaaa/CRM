import { useMutation, useQueryClient } from '@tanstack/react-query';
import { assignLeadOwner, saveLeadDistribution } from './api';
import { distributionKeys } from './queries';

export function useSaveLeadDistributionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (enabled: boolean) => saveLeadDistribution(enabled),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: distributionKeys.settings });
    },
  });
}

export function useAssignLeadOwnerMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (leadId: string) => assignLeadOwner(leadId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: distributionKeys.settings });
    },
  });
}
