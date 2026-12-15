import type { Database } from '../../types/database';

export type SalesTarget = Database['public']['Tables']['sales_targets']['Row'];
export type SalesTargetInsert = Omit<
  Database['public']['Tables']['sales_targets']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;

/**
 * The deal columns the forecast reads. This schema has no closed-at column, so a deal's
 * `created_at` is the only date the won figure can be measured on, which is exactly the basis
 * the reports screen already uses. `expected_close_date` is the forward-looking date.
 */
export interface ForecastDeal {
  id: string;
  title: string;
  stage_id: string;
  owner_id: string | null;
  amount_minor: number;
  created_at: string;
  expected_close_date: string | null;
}
