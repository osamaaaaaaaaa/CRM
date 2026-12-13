import { useQuery } from '@tanstack/react-query';
import { listMembers } from './api';

export const teamKeys = {
  all: ['team'] as const,
};

export function useTeamQuery() {
  return useQuery({
    queryKey: teamKeys.all,
    queryFn: listMembers,
  });
}
