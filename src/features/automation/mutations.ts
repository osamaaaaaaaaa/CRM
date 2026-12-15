import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createRule, deleteRule, updateRule } from './api';
import { automationKeys } from './queries';
import type { AutomationRuleInsert, AutomationRuleUpdate } from './types';

export function useCreateRuleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AutomationRuleInsert) => createRule(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: automationKeys.rules });
    },
  });
}

export function useUpdateRuleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: AutomationRuleUpdate }) =>
      updateRule(id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: automationKeys.rules });
    },
  });
}

export function useDeleteRuleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteRule(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: automationKeys.rules });
      void queryClient.invalidateQueries({ queryKey: automationKeys.runs });
    },
  });
}
