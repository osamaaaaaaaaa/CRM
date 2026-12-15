import { useQuery } from '@tanstack/react-query';
import { getLeadDistribution, listRotationMembers } from './api';

export const distributionKeys = {
  settings: ['lead-distribution'] as const,
  rotation: ['lead-distribution', 'rotation'] as const,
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
