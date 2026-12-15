import type { Database } from '../../types/database';

export type Membership = Database['public']['Tables']['memberships']['Row'];
export type MemberRole = Database['public']['Enums']['member_role'];
export type TeamMember = Database['public']['Functions']['list_team_members']['Returns'][number];
