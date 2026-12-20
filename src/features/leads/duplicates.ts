import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { callRpc } from '../../lib/rpc';
import { updateLead } from '../leads/api';

export interface LeadDuplicate {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: string;
  owner_id: string | null;
  created_at: string;
}

/**
 * The same person, already in this company. The check never blocks a save: it answers the
 * question an agent asks before working a lead twice.
 */
export function useLeadDuplicatesQuery(
  phone: string,
  email: string,
  excludeId: string | undefined
) {
  const digits = phone.replace(/\D/g, '');
  const ready = digits.length >= 7 || email.includes('@');
  return useQuery({
    queryKey: ['lead_duplicates', digits, email.trim().toLowerCase(), excludeId ?? ''],
    queryFn: () =>
      callRpc<LeadDuplicate[]>('lead_duplicates', {
        p_phone: digits.length >= 7 ? phone : null,
        p_email: email.includes('@') ? email.trim() : null,
        p_exclude: excludeId ?? null,
      }),
    enabled: ready,
  });
}

export function useReassignLeadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ownerId }: { id: string; ownerId: string }) =>
      updateLead(id, { owner_id: ownerId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['lead_duplicates'] });
    },
  });
}
