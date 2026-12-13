import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { getInitialSession } from './api';

export interface AuthState {
  session: Session | null;
  tenantId: string | null;
  tenantRole: string | null;
  isLoading: boolean;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    // atob decodes the base64url JWT payload; JSON.parse returns a plain claims object.
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractTenantClaims(session: Session | null): {
  tenantId: string | null;
  tenantRole: string | null;
} {
  if (!session) return { tenantId: null, tenantRole: null };
  const jwtClaims = decodeJwtPayload(session.access_token);
  const jwtAppMeta = jwtClaims?.app_metadata as Record<string, unknown> | undefined;
  const userAppMeta = session.user.app_metadata as Record<string, unknown> | undefined;
  const appMeta = jwtAppMeta ?? userAppMeta;
  const tenantId = typeof appMeta?.tenant_id === 'string' ? appMeta.tenant_id : null;
  const tenantRole = typeof appMeta?.tenant_role === 'string' ? appMeta.tenant_role : null;
  return { tenantId, tenantRole };
}

export function useAuth(): AuthState {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    getInitialSession()
      .then((initialSession) => {
        if (active) {
          setSession(initialSession);
        }
      })
      .catch(() => {
        if (active) {
          setSession(null);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_OUT') {
        queryClient.clear();
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [queryClient]);

  const { tenantId, tenantRole } = extractTenantClaims(session);
  return { session, tenantId, tenantRole, isLoading };
}
