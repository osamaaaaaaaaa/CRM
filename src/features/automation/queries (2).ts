import { useQuery } from '@tanstack/react-query';
import { listRules, listRuns } from './api';

export const automationKeys = {
  rules: ['automation_rules'] as const,
  runs: ['automation_runs'] as const,
};

export function useAutomationRulesQuery() {
  return useQuery({
    queryKey: automationKeys.rules,
    queryFn: listRules,
  });
}

export function useAutomationRunsQuery() {
  return useQuery({
    queryKey: automationKeys.runs,
    queryFn: () => listRuns(100),
    refetchInterval: 60_000,
  });
}
