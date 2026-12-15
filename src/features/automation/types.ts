import type { Database } from '../../types/database';

/**
 * The automation vocabulary, kept deliberately small: three triggers, one cheap
 * condition per trigger, and three actions that write through tables the app already
 * owns. Anything wider would need a scheduler this project does not have.
 */

export type RuleTriggerType = 'deal_stage' | 'lead_created' | 'invoice_overdue';
export type RuleRecordType = 'deal' | 'lead' | 'invoice';

export const RULE_TRIGGER_TYPES: readonly RuleTriggerType[] = [
  'deal_stage',
  'lead_created',
  'invoice_overdue',
];

export type RuleCondition =
  | { kind: 'deal_amount_at_least'; amountMinor: number }
  | { kind: 'lead_source_is'; source: string }
  | { kind: 'invoice_days_late_at_least'; days: number };

export type RuleAction =
  | { kind: 'create_reminder'; dueInDays: number }
  | { kind: 'assign_owner'; userId: string }
  | { kind: 'move_stage'; stageId: string };

/** A rule as the app holds it: the stored jsonb already parsed into typed values. */
export interface AutomationRule {
  id: string;
  name: string;
  isActive: boolean;
  triggerType: RuleTriggerType;
  triggerStageId: string | null;
  condition: RuleCondition | null;
  actions: RuleAction[];
  createdAt: string;
  /** Kept so the screen can explain why an old lead never fired the rule. */
  createdBy: string;
}

export interface AutomationRun {
  id: string;
  ruleId: string;
  recordType: RuleRecordType;
  recordId: string;
  recordLabel: string;
  summary: string;
  status: 'done' | 'failed';
  error: string | null;
  createdAt: string;
}

export type AutomationRuleRow = Database['public']['Tables']['automation_rules']['Row'];
export type AutomationRuleInsert = Omit<
  Database['public']['Tables']['automation_rules']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type AutomationRuleUpdate = Omit<
  Database['public']['Tables']['automation_rules']['Update'],
  'id' | 'tenant_id' | 'created_by' | 'created_at' | 'updated_at'
>;
export type AutomationRunRow = Database['public']['Tables']['automation_runs']['Row'];
export type AutomationRunInsert = Omit<
  Database['public']['Tables']['automation_runs']['Insert'],
  'id' | 'tenant_id' | 'created_by' | 'created_at'
>;

/**
 * One record a rule can act on, flattened to the few facts any trigger or condition
 * needs. Built once per pass from the deals, leads and invoices the app already reads.
 */
export interface AutomationCandidate {
  recordType: RuleRecordType;
  recordId: string;
  label: string;
  amountMinor: number | null;
  source: string | null;
  /** Whole days past the due date, only on an overdue invoice. */
  daysLate: number | null;
  stageId: string | null;
  createdAt: string;
  ownerId: string | null;
  links: {
    leadId: string | null;
    dealId: string | null;
    contactId: string | null;
    companyId: string | null;
  };
}

export interface PlannedRun {
  rule: AutomationRule;
  candidate: AutomationCandidate;
  dedupeKey: string;
  actions: RuleAction[];
}

export interface AutomationPassResult {
  fired: number;
  failed: number;
  skipped: number;
}
