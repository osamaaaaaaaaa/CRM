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

/**
 * The tenant a session belongs to.
 *
 * The claims come from the custom access token hook, which stamps the JWT only: the stored
 * `user.app_metadata` does not carry them. Reading the JWT first and falling back per field
 * (not per object, where an empty `{}` in the token used to hide a populated user record) is
 * what keeps every screen that asks for the tenant from waiting forever.
 */
export function extractTenantClaims(session: Session | null): {
  tenantId: string | null;
  tenantRole: string | null;
} {
  if (!session) return { tenantId: null, tenantRole: null };
  const jwtClaims = decodeJwtPayload(session.access_token);
  const jwtAppMeta = (jwtClaims?.app_metadata ?? {}) as Record<string, unknown>;
  const userAppMeta = (session.user.app_metadata ?? {}) as Record<string, unknown>;
  const tenantId =
    typeof jwtAppMeta.tenant_id === 'string'
      ? jwtAppMeta.tenant_id
      : typeof userAppMeta.tenant_id === 'string'
        ? userAppMeta.tenant_id
        : null;
  const tenantRole =
    typeof jwtAppMeta.tenant_role === 'string'
      ? jwtAppMeta.tenant_role
      : typeof userAppMeta.tenant_role === 'string'
        ? userAppMeta.tenant_role
        : null;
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
