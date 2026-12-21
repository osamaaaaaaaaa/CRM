import { useQuery } from '@tanstack/react-query';
import {
  getDistributionOverview,
  getLeadDistribution,
  getLeadDistributionInfo,
  listDistributionRules,
  listRotationMembers,
} from './api';

export const distributionKeys = {
  settings: ['lead-distribution'] as const,
  rotation: ['lead-distribution', 'rotation'] as const,
  overview: ['lead-distribution', 'overview'] as const,
  rules: ['lead-distribution', 'rules'] as const,
  lead: (leadId: string) => ['lead-distribution', 'lead', leadId] as const,
};

export function useLeadDistributionQuery() {
  return useQuery({
    queryKey: distributionKeys.settings,
    queryFn: getLeadDistribution,
  });
}

export function useRotationMembersQuery() {
  return useQuery({
    queryKey: distributionKeys.rotation,
    queryFn: listRotationMembers,
  });
}

export function useDistributionOverviewQuery() {
  return useQuery({
    queryKey: distributionKeys.overview,
    queryFn: getDistributionOverview,
  });
}

export function useDistributionRulesQuery() {
  return useQuery({
    queryKey: distributionKeys.rules,
    queryFn: listDistributionRules,
  });
}

/** Why this lead went where it went. A lead that was never distributed reads as nulls. */
export function useLeadDistributionInfoQuery(leadId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: distributionKeys.lead(leadId),
    queryFn: () => getLeadDistributionInfo(leadId),
    enabled: (options.enabled ?? true) && leadId !== '',
  });
}
