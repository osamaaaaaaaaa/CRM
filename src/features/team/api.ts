import { supabase } from '../../lib/supabase';
import type { MemberRole, Membership } from './types';

export async function listMembers(): Promise<Membership[]> {
  const { data, error } = await supabase
    .from('memberships')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: true })
    .limit(50);

  if (error) throw error;
  return data;
}

export async function inviteMember(email: string, role: MemberRole): Promise<string> {
  const { data, error } = await supabase.rpc('invite_member', {
    p_email: email,
    p_role: role,
  });

  if (error) throw error;
  return data;
}
