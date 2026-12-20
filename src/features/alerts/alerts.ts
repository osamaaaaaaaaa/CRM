import { useQuery } from '@tanstack/react-query';
import { callRpc } from '../../lib/rpc';

export type AttentionKind = 'hold' | 'lead' | 'commission' | 'approval';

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
      const rows = await callRpc<AttentionCounts[]>('attention_counts');
      return rows[0] ?? { holds: 0, leads: 0, commissions: 0, approvals: 0 };
    },
    enabled: options.enabled ?? true,
  });
}

export function attentionTotal(counts: AttentionCounts | undefined): number {
  if (!counts) return 0;
  return counts.holds + counts.leads + counts.commissions + counts.approvals;
}
