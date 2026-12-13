import type { Database } from '../../types/database';

export type Membership = Database['public']['Tables']['memberships']['Row'];
export type MemberRole = Database['public']['Enums']['member_role'];
