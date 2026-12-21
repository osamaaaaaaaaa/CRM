import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { callRpc } from '../../lib/rpc';

/**
 * The alerts screen reads one list and one set of counts.
 *
 * Kinds are codes from the database; the words live in ar.ts. `cold_lead` is the manager's
 * alert about a lead that engaged and then went quiet: its detail is the engagement that made
 * it hot ('quote', 'visit' or 'callback'), and `at` is the last contact, so the screen counts
 * the quiet days itself.
 */
export type AttentionKind = 'hold' | 'lead' | 'cold_lead' | 'commission' | 'approval';

export type ColdLeadEngagement = 'quote' | 'visit' | 'callback';

/** The fixed set of reasons a manager can dismiss a cold-lead alert with. */
export type ColdLeadDismissReason = 'contacted' | 'not_hot' | 'wrong_data' | 'other';

export interface AttentionItem {
  kind: AttentionKind;
  ref_id: string;
  title: string;
  detail: string;
  at: string | null;
  severity: 'danger' | 'warning';
}

export interface AttentionCounts {
  holds: number;
  leads: number;
  commissions: number;
  approvals: number;
  coldLeads: number;
}

export function useAttentionItemsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['alerts', 'items'],
    queryFn: () => callRpc<AttentionItem[]>('attention_items'),
    enabled: options.enabled ?? true,
  });
}

export function useAttentionCountsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['alerts', 'counts'],
    queryFn: async () => {
      const rows =
        await callRpc<(Omit<AttentionCounts, 'coldLeads'> & { cold_leads: number | null })[]>(
          'attention_counts'
        );
      const row = rows[0];
      return {
        holds: Number(row?.holds ?? 0),
        leads: Number(row?.leads ?? 0),
        commissions: Number(row?.commissions ?? 0),
        approvals: Number(row?.approvals ?? 0),
        coldLeads: Number(row?.cold_leads ?? 0),
      };
    },
    enabled: options.enabled ?? true,
  });
}

export function attentionTotal(counts: AttentionCounts | undefined): number {
  if (!counts) return 0;
  return counts.holds + counts.leads + counts.commissions + counts.approvals + counts.coldLeads;
}

/** Dismissing is final for that lead: the alert is gone for good, and the reason is recorded. */
export function useDismissColdLeadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { leadId: string; reason: ColdLeadDismissReason; note: string | null }) =>
      callRpc<void>('dismiss_cold_lead', {
        p_lead_id: input.leadId,
        p_reason: input.reason,
        p_note: input.note,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });
}
