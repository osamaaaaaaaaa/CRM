import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  assignLeadOwner,
  removeDistributionRule,
  saveDistributionRule,
  saveLeadDistribution,
  setDistributionRuleKind,
} from './api';
import { distributionKeys } from './queries';
import type { DistributionRuleField, DistributionRuleKind } from './types';

function useInvalidateDistribution() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: distributionKeys.settings });
    void queryClient.invalidateQueries({ queryKey: distributionKeys.overview });
    void queryClient.invalidateQueries({ queryKey: distributionKeys.rules });
  };
}

export function useSaveLeadDistributionMutation() {
  const invalidate = useInvalidateDistribution();

  return useMutation({
    mutationFn: (enabled: boolean) => saveLeadDistribution(enabled),
    onSuccess: invalidate,
  });
}

export function useAssignLeadOwnerMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (leadId: string) => assignLeadOwner(leadId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: distributionKeys.settings });
      void queryClient.invalidateQueries({ queryKey: distributionKeys.overview });
    },
  });
}

export function useSetDistributionRuleKindMutation() {
  const invalidate = useInvalidateDistribution();

  return useMutation({
    mutationFn: (rule: DistributionRuleKind) => setDistributionRuleKind(rule),
    onSuccess: invalidate,
  });
}

export function useSaveDistributionRuleMutation() {
  const invalidate = useInvalidateDistribution();

  return useMutation({
    mutationFn: (input: { kind: DistributionRuleField; value: string; userId: string }) =>
      saveDistributionRule(input.kind, input.value, input.userId),
    onSuccess: invalidate,
  });
}

export function useRemoveDistributionRuleMutation() {
  const invalidate = useInvalidateDistribution();

  return useMutation({
    mutationFn: (id: string) => removeDistributionRule(id),
    onSuccess: invalidate,
  });
}
