import type { Database } from '../../types/database';

export type LeadDistribution = Database['public']['Tables']['lead_distribution']['Row'];
export type RotationMember =
  Database['public']['Functions']['list_distribution_members']['Returns'][number];
