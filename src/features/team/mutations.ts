import { useMutation, useQueryClient } from '@tanstack/react-query';
import { inviteMember, removeMember, setMemberDisplayName } from './api';
import { teamKeys } from './queries';
import type { MemberRole } from './types';

export function useInviteMemberMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ email, role }: { email: string; role: MemberRole }) => inviteMember(email, role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamKeys.all });
    },
  });
}

export function useRemoveMemberMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (membershipId: string) => removeMember(membershipId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamKeys.all });
    },
  });
}

export function useSetMemberDisplayNameMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ membershipId, name }: { membershipId: string; name: string }) =>
      setMemberDisplayName(membershipId, name),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: teamKeys.all });
    },
  });
}
