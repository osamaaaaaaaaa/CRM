import { supabase } from '../../lib/supabase';
import type { MemberRole, TeamMember } from './types';

export async function listMembers(): Promise<TeamMember[]> {
  const { data, error } = await supabase.rpc('list_team_members');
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

export async function removeMember(membershipId: string): Promise<void> {
  const { error } = await supabase.from('memberships').delete().eq('id', membershipId);
  if (error) throw error;
}
