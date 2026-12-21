import type { Database } from '../../types/database';

export type LeadDistribution = Database['public']['Tables']['lead_distribution']['Row'];
export type RotationMember =
  Database['public']['Functions']['list_distribution_members']['Returns'][number];

/** The rule the owner picked. The database holds the same three values. */
export type DistributionRuleKind = 'round_robin' | 'by_source' | 'by_area';

/** What kind of lead value a mapping matches: the source it came from, or the area it is in. */
export type DistributionRuleField = 'source' | 'area';

export interface DistributionOverview {
  enabled: boolean;
  rule: DistributionRuleKind;
  last_assigned_user_id: string | null;
  assigned_count: number;
}

export interface DistributionRuleRow {
  id: string;
  rule_kind: DistributionRuleField;
  match_value: string;
  user_id: string;
  email: string;
  /** False when the mapped member is no longer an active owner, admin or sales member. */
  eligible: boolean;
}

/** Why one lead went where it went, as the trigger recorded it. */
export interface LeadDistributionInfo {
  owner_id: string | null;
  reason: string | null;
  matched: string | null;
}
