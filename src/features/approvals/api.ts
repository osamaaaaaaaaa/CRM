import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';

export type ApprovalKind = 'discount' | 'hold_extension';
export type ApprovalStatus = 'pending' | 'approved' | 'refused';

export interface ApprovalRow {
  id: string;
  kind: ApprovalKind;
  status: ApprovalStatus;
  unit_id: string | null;
  unit_code: string | null;
  project_name: string | null;
  hold_id: string | null;
  hold_expires_at: string | null;
  amount_minor: number | null;
  extended_to: string | null;
  reason: string;
  requested_by: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}

export interface ApprovalUnit {
  id: string;
  code: string;
  price_minor: number;
  project_id: string;
}

export interface ApprovalHold {
  id: string;
  unit_id: string;
  expires_at: string;
  customer_name: string | null;
  status: string;
}

export const approvalsKeys = {
  all: ['approvals'] as const,
  rows: ['approvals', 'rows'] as const,
  units: ['approvals', 'units'] as const,
  holds: ['approvals', 'holds'] as const,
};

export function useApprovalsQuery() {
  return useQuery({
    queryKey: approvalsKeys.rows,
    queryFn: () => callRpc<ApprovalRow[]>('approval_rows', { p_status: null }),
  });
}

export function useApprovalUnitsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: approvalsKeys.units,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('units')
        .select('id,code,price_minor,project_id')
        .order('code', { ascending: true })
        .limit(500);
      if (error) throw error;
      return data as ApprovalUnit[];
    },
    enabled: options.enabled ?? true,
  });
}

export function useApprovalHoldsQuery(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: approvalsKeys.holds,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('unit_holds')
        .select('id,unit_id,expires_at,customer_name,status')
        .eq('status', 'active')
        .order('expires_at', { ascending: true })
        .limit(200);
      if (error) throw error;
      return data as ApprovalHold[];
    },
    enabled: options.enabled ?? true,
  });
}

export function useRequestApprovalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      kind: ApprovalKind;
      unitId: string | null;
      holdId: string | null;
      amountMinor: number | null;
      extendedTo: string | null;
      reason: string;
    }) =>
      callRpc<string>('request_approval', {
        p_kind: input.kind,
        p_unit_id: input.unitId,
        p_hold_id: input.holdId,
        p_amount_minor: input.amountMinor,
        p_extended_to: input.extendedTo,
        p_reason: input.reason,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: approvalsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['units'] });
    },
  });
}

export function useDecideApprovalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; approve: boolean; note: string }) =>
      callRpc<void>('decide_approval', {
        p_id: input.id,
        p_approve: input.approve,
        p_note: input.note.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: approvalsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['units'] });
      void queryClient.invalidateQueries({ queryKey: ['reservations'] });
    },
  });
}
