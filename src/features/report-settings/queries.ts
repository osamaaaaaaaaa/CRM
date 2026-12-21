import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { DEFAULT_REPORT_SETTINGS, type ReportSettings } from './types';

export const reportSettingsKeys = {
  settings: (tenantId: string) => ['report-settings', tenantId] as const,
};

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  return code === '42P01' || code === 'PGRST205' || code === 'PGRST204';
}

export interface ReportSettingsState {
  settings: ReportSettings;
  /** False while the table is not on this project yet; the screen says so instead of failing. */
  available: boolean;
}

/**
 * The workspace's report settings.
 *
 * Before the migration lands the row does not exist, so the screen opens on the defaults with a
 * banner that says the setup is not on the server yet — it does not pretend to have saved
 * anything, and it does not show an error the owner cannot act on.
 */
export function useReportSettingsQuery(tenantId: string | null) {
  return useQuery({
    queryKey: reportSettingsKeys.settings(tenantId ?? 'none'),
    queryFn: async (): Promise<ReportSettingsState> => {
      if (!tenantId) return { settings: DEFAULT_REPORT_SETTINGS, available: false };
      const { data, error } = await supabase
        .from('report_settings')
        .select('enabled,recipients,weekday,send_hour,send_minute,last_sent_at')
        .eq('tenant_id', tenantId)
        .maybeSingle();
      if (error) {
        if (isMissingTableError(error)) {
          return { settings: DEFAULT_REPORT_SETTINGS, available: false };
        }
        throw error;
      }
      if (!data) return { settings: DEFAULT_REPORT_SETTINGS, available: true };
      return {
        available: true,
        settings: {
          enabled: data.enabled,
          recipients: data.recipients ?? [],
          weekday: data.weekday,
          hour: data.send_hour,
          minute: data.send_minute,
          lastSentAt: data.last_sent_at,
          hasCredential: false,
          credentialUpdatedAt: null,
        },
      };
    },
    enabled: Boolean(tenantId),
    staleTime: 30_000,
  });
}

export interface SaveReportSettingsInput {
  tenantId: string;
  settings: ReportSettings;
}

/**
 * Write the workspace's settings row.
 *
 * The row is the whole configuration: turning the report off is a value in it, not a separate
 * action, so the same call covers every field on the screen. RLS decides who may write: the
 * insert and update policies require the owner role of this workspace.
 */
export function useSaveReportSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tenantId, settings }: SaveReportSettingsInput) => {
      const { error } = await supabase.from('report_settings').upsert(
        {
          tenant_id: tenantId,
          enabled: settings.enabled,
          recipients: settings.recipients
            .map((email) => email.trim().toLowerCase())
            .filter(Boolean),
          weekday: settings.weekday,
          send_hour: settings.hour,
          send_minute: settings.minute,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tenant_id' }
      );
      if (error) throw error;
      return settings;
    },
    onSuccess: (_settings, variables) => {
      void queryClient.invalidateQueries({
        queryKey: reportSettingsKeys.settings(variables.tenantId),
      });
    },
  });
}

export interface ReportMailProbe {
  /** Whether the platform has a sending credential at all. Not this workspace's business beyond that. */
  platformConnected: boolean;
  senderEmail: string | null;
}

/**
 * Ask the sending function whether the platform can send at all.
 *
 * The console's credential table is not readable by a workspace, so the answer comes from the
 * function, which checks that the caller belongs to this workspace before answering. Until it
 * is connected, the settings screen says so instead of promising a report that cannot leave.
 */
export function useReportMailProbeQuery(tenantId: string | null) {
  return useQuery({
    queryKey: ['report-mail-probe', tenantId ?? 'none'],
    queryFn: async (): Promise<ReportMailProbe> => {
      const { data, error } = await supabase.functions.invoke<ReportMailProbe>('weekly-report', {
        body: { action: 'probe', tenantId },
      });
      if (error) throw error;
      return {
        platformConnected: Boolean(data?.platformConnected),
        senderEmail: data?.senderEmail ?? null,
      };
    },
    enabled: Boolean(tenantId),
    staleTime: 60_000,
    retry: false,
  });
}

export interface TestReportInput {
  tenantId: string;
  to: string;
}

/** One test mail, to one address, through the same rendering the weekly send uses. */
export function useTestReportMutation() {
  return useMutation({
    mutationFn: async ({ tenantId, to }: TestReportInput) => {
      const { data, error } = await supabase.functions.invoke<{
        sent: boolean;
        from?: string;
        to?: string;
        error?: string;
      }>('weekly-report', { body: { tenantId, to } });
      if (error) throw error;
      if (!data?.sent) throw new Error(data?.error ?? 'not_sent');
      return data;
    },
  });
}
