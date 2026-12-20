import type { Database } from '../../types/database';

export type CommissionStatus = 'expected' | 'due' | 'paid';

export type DealCommission = Database['public']['Tables']['deal_commissions']['Row'];
export type CommissionShare = Database['public']['Tables']['commission_shares']['Row'];

/** One share as `commission_rows()` returns it inside the JSON payload. */
export interface CommissionRowShare {
  id: string;
  agent_id: string;
  share_bp: number;
  amount_minor: number;
}

/** One row of `commission_rows()`: a commission with its project and its split. */
export interface CommissionRow {
  id: string;
  deal_id: string;
  deal_title: string;
  project_id: string | null;
  project_name: string | null;
  rate_bp: number;
  base_minor: number;
  expected_minor: number;
  status: CommissionStatus;
  due_date: string | null;
  paid_date: string | null;
  reference: string | null;
  /**
   * The free-text note on the commission. `commission_rows()` does not return it, so a row that
   * came from the list leaves this undefined and the sheet reads it before it saves; a row built
   * from `fetchCommissionRow()` carries it. Never send a note the person did not touch.
   */
  notes?: string | null;
  shares: CommissionRowShare[];
  total_count: number;
}

export interface CommissionTotals {
  expected_minor: number;
  due_minor: number;
  paid_minor: number;
  deals_count: number;
}

export interface CommissionAgentSummary {
  agent_id: string;
  expected_minor: number;
  due_minor: number;
  paid_minor: number;
  deals_count: number;
}

export interface CommissionProjectSummary {
  project_id: string | null;
  project_name: string | null;
  expected_minor: number;
  due_minor: number;
  paid_minor: number;
  deals_count: number;
}

export interface CommissionFilters {
  /** `YYYY-MM`, or empty for every month. */
  month: string;
  agentId: string;
  projectId: string;
}
