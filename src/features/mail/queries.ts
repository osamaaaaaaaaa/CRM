import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { fetchMailStatus, fetchMailThread } from './client';
import type { MailRecord } from './types';

function useMailScope() {
  const [scope, setScope] = useState<string | null>(null);
  useEffect(() => {
    function update(session: Session | null) {
      const tenant = session?.user.app_metadata.tenant_id;
      setScope(session && typeof tenant === 'string' ? `${tenant}:${session.user.id}` : null);
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => update(session));
    return () => data.subscription.unsubscribe();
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
