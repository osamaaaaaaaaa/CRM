import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import type { ReportMailConnection, ReportMailProvider } from './types';

export const platformMailKeys = {
  connection: ['platform', 'report-mail'] as const,
};

/** What the function answers: the state of the credential, never the credential. */
interface MailStatus {
  connected: boolean;
  provider: ReportMailProvider | null;
  senderEmail: string | null;
  updatedAt: string | null;
}

async function invokeMail(body: Record<string, unknown>): Promise<MailStatus> {
  const { data, error } = await supabase.functions.invoke<MailStatus>('platform-report-mail', {
    body,
  });
  if (error) throw error;
  if (!data) throw new Error('empty_response');
  return data;
}

function toConnection(status: MailStatus): ReportMailConnection {
  return {
    provider: status.provider ?? null,
    senderEmail: status.senderEmail ?? null,
    connected: Boolean(status.connected),
    updatedAt: status.updatedAt ?? null,
    available: true,
  };
}

/**
 * The platform's sending connection, as the console is allowed to see it.
 *
 * Read through the function, not from the table: `platform_report_mail` has RLS on and no
 * policy, so a client select returns zero rows by design. The function is the only reader, and
 * it answers with state only.
 */
export function useReportMailQuery() {
  return useQuery({
    queryKey: platformMailKeys.connection,
    queryFn: async (): Promise<ReportMailConnection> =>
      toConnection(await invokeMail({ action: 'status' })),
    staleTime: 30_000,
    retry: false,
  });
}

export interface SaveReportMailInput {
  provider: ReportMailProvider;
  senderEmail: string;
  /** The app password. It leaves this screen once and is never readable again. */
  secret: string;
}

export function useSaveReportMailMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveReportMailInput) =>
      toConnection(await invokeMail({ action: 'set', ...input })),
    onSuccess: (connection) => {
      queryClient.setQueryData(platformMailKeys.connection, connection);
    },
  });
}

export function useClearReportMailMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => toConnection(await invokeMail({ action: 'clear' })),
    onSuccess: (connection) => {
      queryClient.setQueryData(platformMailKeys.connection, connection);
    },
  });
}
