import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { extractTenantClaims } from '../auth/useAuth';
import { supabase } from '../../lib/supabase';
import { fetchMailStatus, fetchMailThread } from './client';
import type { MailRecord } from './types';

/**
 * Which mailbox the status belongs to.
 *
 * The tenant is read from the token claims, the same place the rest of the app reads it: the
 * hook that stamps `tenant_id` writes the JWT only, so `session.user.app_metadata` has no
 * tenant in it. Reading the user record here left the scope null forever, which disabled the
 * status query and left the mail screen on its skeleton with nothing in flight.
 */
function useMailScope(): string | null {
  const [scope, setScope] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    function update(session: Session | null) {
      if (!active) return;
      if (!session) {
        setScope('');
        return;
      }
      const { tenantId } = extractTenantClaims(session);
      // An empty string is a settled answer (signed in, no company); null means still asking.
      setScope(tenantId ? `${tenantId}:${session.user.id}` : '');
    }
    void supabase.auth.getSession().then(({ data }) => update(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => update(session));
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return scope;
}

export function useMailStatusQuery() {
  const scope = useMailScope();
  return useQuery({
    queryKey: ['mail', scope, 'status'],
    queryFn: fetchMailStatus,
    enabled: scope !== null,
    staleTime: 20_000,
    retry: false,
  });
}

export function useMailThreadQuery(target: MailRecord | null) {
  const scope = useMailScope();
  return useInfiniteQuery({
    queryKey: ['mail', scope, 'thread', target],
    queryFn: ({ pageParam }) => {
      if (!target) throw new Error('missing mail record');
      return fetchMailThread(target, pageParam);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: scope !== null && target !== null,
    staleTime: 20_000,
    retry: false,
  });
}
