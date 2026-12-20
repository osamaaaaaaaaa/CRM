import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import { ar } from '../../i18n/ar';

export type DormantOutcome = keyof typeof ar.dormant.outcomes;
export type DormantKind = keyof typeof ar.dormant.kinds;

export interface DormantLead {
  lead_id: string;
  name: string;
  phone: string | null;
  status: string;
  owner_id: string | null;
  last_contact_at: string;
  last_kind: string | null;
  last_outcome: string | null;
  days_quiet: number;
}

export const dormantKeys = {
  all: ['dormant'] as const,
  list: (days: number | null, agentId: string) => ['dormant', 'list', days, agentId] as const,
  settings: ['dormant', 'settings'] as const,
};

export async function listDormantLeads(
  days: number | null,
  agentId: string | null
): Promise<DormantLead[]> {
  return callRpc<DormantLead[]>('dormant_leads', {
    p_days: days,
    p_agent: agentId,
  });
}

export function useDormantLeadsQuery(days: number | null, agentId: string) {
  return useQuery({
    queryKey: dormantKeys.list(days, agentId),
    queryFn: () => listDormantLeads(days, agentId || null),
  });
}

export function useDormantSettingsQuery() {
  return useQuery({
    queryKey: dormantKeys.settings,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dormant_lead_settings')
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveDormantDaysMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (days: number) => {
      const { data: existing, error: readError } = await supabase
        .from('dormant_lead_settings')
        .select('tenant_id')
        .maybeSingle();
      if (readError) throw readError;
      const tenantId = existing?.tenant_id;
      if (!tenantId) throw new Error('missing_tenant');
      const { error } = await supabase
        .from('dormant_lead_settings')
        .upsert({ tenant_id: tenantId, days, updated_by: null }, { onConflict: 'tenant_id' });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dormantKeys.all });
    },
  });
}

export function useLogLeadContactMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      leadId: string;
      outcome: DormantOutcome;
      kind: DormantKind;
      note: string;
    }) => {
      await callRpc<string>('log_lead_contact', {
        p_lead_id: input.leadId,
        p_outcome: input.outcome,
        p_subject: ar.dormant.subject,
        p_kind: input.kind,
        p_note: input.note.trim() || null,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dormantKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['activities'] });
    },
  });
}
