import type { Database } from '../../types/database';

export type Membership = Database['public']['Tables']['memberships']['Row'];
export type MemberRole = Database['public']['Enums']['member_role'];
/**
 * One row of `list_team_members()`.
 *
 * `full_name` is the name on the person's own account. It arrives with the
 * `20261217150000_member_full_name` migration, so it is optional here: the generated
 * types predate that column and a database that has not been migrated yet simply
 * leaves the field out, which the name resolver treats as "not set".
 */
export type TeamMember = Database['public']['Functions']['list_team_members']['Returns'][number] & {
  full_name?: string | null;
};
