import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { fetchMailStatus, fetchMailThread } from './client';
import type { MailAccount } from './types';

export const mailKeys = {
  status: ['mail', 'status'] as const,
  account: ['mail', 'account'] as const,
  thread: (address: string) => ['mail', 'thread', address] as const,
};

/**
 * Whether the `mail` function has a Google client at all. A failure here (the
 * function is not deployed yet, or the machine is offline) is not a page error:
 * the panel explains it and offers the mail-client fallback.
 */
export function useMailStatusQuery() {
  return useQuery({
    queryKey: mailKeys.status,
    queryFn: fetchMailStatus,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/**
 * The connected mailbox. Read straight from `email_accounts`, which the owner
 * can see through row level security; the tokens live in another table no
 * client can read.
 */
export function useMailAccountQuery() {
  return useQuery({
    queryKey: mailKeys.account,
    queryFn: async (): Promise<MailAccount | null> => {
      const { data, error } = await supabase
        .from('email_accounts')
        .select('id, address, scopes, status, connected_at, last_used_at')
        .eq('provider', 'gmail')
        .eq('status', 'connected')
        .limit(1);
      if (error) throw error;
      return data[0] ?? null;
    },
    staleTime: 60_000,
    retry: false,
  });
}

/** The conversation with one customer address, read live from Gmail. */
export function useMailThreadQuery(address: string | null, enabled: boolean) {
  return useQuery({
    queryKey: mailKeys.thread(address ?? ''),
    queryFn: () => fetchMailThread(address ?? ''),
    enabled: enabled && address !== null && address !== '',
    staleTime: 30_000,
    retry: false,
  });
}
