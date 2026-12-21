import { supabase } from '../../lib/supabase';
import type { MemberRole } from './types';

/**
 * Invitations, over a link the owner sends himself.
 *
 * The tables and functions here are newer than the generated `src/types/database.ts`, which is
 * regenerated with `npm run db:types` and is not hand-edited, so these calls go through a small
 * untyped view of the same client. The casts are the reason, and they disappear the moment the
 * types are regenerated.
 */
interface InviteRow {
  id: string;
  email: string;
  full_name: string | null;
  role: MemberRole;
  token: string;
  status: 'pending' | 'accepted' | 'revoked';
  created_at: string;
  expires_at: string;
}

const client = supabase as unknown as {
  from(table: string): {
    select(columns: string): {
      eq(
        column: string,
        value: string
      ): {
        order(
          column: string,
          options: { ascending: boolean }
        ): Promise<{
          data: InviteRow[] | null;
          error: unknown;
        }>;
      };
    };
    insert(row: Record<string, unknown>): {
      select(columns: string): {
        single(): Promise<{ data: InviteRow | null; error: unknown }>;
      };
    };
    update(row: Record<string, unknown>): {
      eq(column: string, value: string): Promise<{ error: unknown }>;
    };
  };
  rpc(name: string, args: Record<string, unknown>): Promise<{ data: unknown; error: unknown }>;
};

/** The link the owner copies. The token is the whole secret, so nothing else is needed. */
export function inviteLink(token: string): string {
  return `${window.location.origin}/join/${token}`;
}

export async function listInvites(): Promise<InviteRow[]> {
  const { data, error } = await client
    .from('team_invites')
    .select('id, email, full_name, role, token, status, created_at, expires_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createInvite(input: {
  email: string;
  fullName: string;
  role: MemberRole;
}): Promise<InviteRow> {
  const { data, error } = await client
    .from('team_invites')
    .insert({
      email: input.email.trim().toLowerCase(),
      full_name: input.fullName.trim() || null,
      role: input.role,
    })
    .select('id, email, full_name, role, token, status, created_at, expires_at')
    .single();
  if (error) throw error;
  if (!data) throw new Error('invite_not_created');
  return data;
}

export async function revokeInvite(id: string): Promise<void> {
  const { error } = await client.from('team_invites').update({ status: 'revoked' }).eq('id', id);
  if (error) throw error;
}

export interface InvitePreview {
  tenant_name: string;
  email_hint: string;
  role: MemberRole;
  expired: boolean;
}

export async function previewInvite(token: string): Promise<InvitePreview | null> {
  const { data, error } = await client.rpc('team_invite_preview', { p_token: token });
  if (error) throw error;
  const rows = (data ?? []) as InvitePreview[];
  return rows[0] ?? null;
}

/** Turns the token into an active membership for the signed-in person. Returns the company. */
export async function acceptInvite(token: string): Promise<string> {
  const { data, error } = await client.rpc('accept_team_invite', { p_token: token });
  if (error) throw error;
  return data as string;
}
