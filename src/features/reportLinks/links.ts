import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { callRpc } from '../../lib/rpc';

export interface ReportLink {
  id: string;
  project_id: string;
  label: string | null;
  period_days: number;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface ProjectReport {
  project_name: string;
  period_start: string;
  period_end: string;
  units_sold: number;
  total_value_minor: number;
  commission_due_minor: number;
}

export function useReportLinksQuery(projectId: string | undefined) {
  return useQuery({
    queryKey: ['report_links', projectId ?? ''],
    queryFn: () => callRpc<ReportLink[]>('report_links', { p_project_id: projectId ?? '' }),
    enabled: Boolean(projectId),
  });
}

export function useCreateReportLinkMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { periodDays: number; validDays: number; label: string }) =>
      callRpc<string>('create_project_report_link', {
        p_project_id: projectId,
        p_period_days: input.periodDays,
        p_days_valid: input.validDays,
        p_label: input.label.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['report_links', projectId] });
    },
  });
}

export function useRevokeReportLinkMutation(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => callRpc<void>('revoke_project_report_link', { p_id: id }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['report_links', projectId] });
    },
  });
}

/** The public read: the token is the whole credential. */
export async function fetchProjectReport(token: string): Promise<ProjectReport | null> {
  const rows = await callRpc<ProjectReport[]>('project_report', { p_token: token });
  return rows[0] ?? null;
}
