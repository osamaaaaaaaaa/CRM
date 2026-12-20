import { useQuery } from '@tanstack/react-query';
import {
  listMemberDeals,
  listMemberLateFollowups,
  listMemberLeads,
  listMemberWork,
  loadTeamPerformance,
  loadTeamPerformanceFromTables,
} from './api';
import { isMissingFunctionError } from '../../lib/rpc';

export const performanceKeys = {
  team: (fromKey: string, toKey: string) => ['performance', 'team', fromKey, toKey] as const,
  member: (userId: string) => ['performance', 'member', userId] as const,
};

/**
 * The month, from the function when the project has it and from the tables when it does not.
 *
 * The screen above cannot tell the difference: both paths answer the same payload. Only a
 * missing function falls through; a refusal or a dropped connection is still an error, because
 * those are the caller's problem to see, not something to paper over with a second read.
 */
export function useTeamPerformanceQuery(fromKey: string, toKey: string, todayKey: string) {
  return useQuery({
    queryKey: performanceKeys.team(fromKey, toKey),
    queryFn: async () => {
      try {
        return await loadTeamPerformance(fromKey, toKey, todayKey);
      } catch (error) {
        if (!isMissingFunctionError(error)) throw error;
        return loadTeamPerformanceFromTables(fromKey, toKey, todayKey);
      }
    },
    staleTime: 60_000,
  });
}

export interface MemberWork {
  leads: Awaited<ReturnType<typeof listMemberLeads>>;
  deals: Awaited<ReturnType<typeof listMemberDeals>>;
  work: Awaited<ReturnType<typeof listMemberWork>>;
  late: Awaited<ReturnType<typeof listMemberLateFollowups>>;
}

/** The member page's four lists, in one query so one spinner covers them all. */
export function useMemberWorkQuery(userId: string | undefined, nowIso: string) {
  return useQuery({
    queryKey: [...performanceKeys.member(userId ?? 'none'), nowIso.slice(0, 10)],
    queryFn: async (): Promise<MemberWork> => {
      if (!userId) throw new Error('missing member');
      const [leads, deals, work, late] = await Promise.all([
        listMemberLeads(userId),
        listMemberDeals(userId),
        listMemberWork(userId),
        listMemberLateFollowups(userId, nowIso),
      ]);
      return { leads, deals, work, late };
    },
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}
