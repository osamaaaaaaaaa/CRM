import { z } from 'zod';
import { ar } from '../../i18n/ar';
import { formatMoneyEGP } from '../../lib/format';
import { fillTemplate } from '../../lib/template';
import type { PipelineStage } from '../deals/types';
import type { TeamMember } from '../team/types';
import type {
  AutomationRule,
  AutomationRuleRow,
  RuleAction,
  RuleCondition,
  RuleTriggerType,
  RuleRecordType,
} from './types';

/**
 * The stored jsonb is parsed into typed values here and nowhere else. A rule whose
 * jsonb does not fit the vocabulary is dropped from the list instead of being run
 * with a guess: an automation that half-understands itself is worse than one that
 * is missing, and the screen still shows the rules that are well formed.
 */

const conditionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('deal_amount_at_least'), amountMinor: z.number().int().min(0) }),
  z.object({ kind: z.literal('lead_source_is'), source: z.string().min(1).max(80) }),
  z.object({
    kind: z.literal('invoice_days_late_at_least'),
    days: z.number().int().min(0).max(365),
  }),
]);

const actionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('create_reminder'), dueInDays: z.number().int().min(0).max(60) }),
  z.object({ kind: z.literal('assign_owner'), userId: z.string().min(1) }),
  z.object({ kind: z.literal('move_stage'), stageId: z.string().min(1) }),
]);

const triggerSchema = z.enum(['deal_stage', 'lead_created', 'invoice_overdue']);

export function parseRule(row: AutomationRuleRow): AutomationRule | null {
  const trigger = triggerSchema.safeParse(row.trigger_type);
  if (!trigger.success) return null;

  let condition: RuleCondition | null = null;
  if (row.condition !== null) {
    const parsed = conditionSchema.safeParse(row.condition);
    if (!parsed.success) return null;
    condition = parsed.data;
  }

  const actions: RuleAction[] = [];
  if (!Array.isArray(row.actions)) return null;
  for (const raw of row.actions) {
    const parsed = actionSchema.safeParse(raw);
    if (!parsed.success) return null;
    actions.push(parsed.data);
  }
  if (actions.length === 0) return null;

  return {
    id: row.id,
    name: row.name,
    isActive: row.is_active,
    triggerType: trigger.data,
    triggerStageId: row.trigger_stage_id,
    condition,
    actions,
    createdAt: row.created_at,
    createdBy: row.created_by,
  };
}

/** The record a trigger watches, so the planner and the screen agree on one mapping. */
export function recordTypeForTrigger(trigger: RuleTriggerType): RuleRecordType {
  switch (trigger) {
    case 'deal_stage':
      return 'deal';
    case 'lead_created':
      return 'lead';
    case 'invoice_overdue':
      return 'invoice';
  }
}

export interface RuleContext {
  stages: PipelineStage[];
  members: TeamMember[];
}

function stageName(context: RuleContext, stageId: string): string {
  const stage = context.stages.find((row) => row.id === stageId);
  return stage ? stage.name : ar.automation.unknownStage;
}

function memberName(context: RuleContext, userId: string): string {
  const member = context.members.find((row) => row.user_id === userId);
  return member ? member.email : ar.automation.unknownMember;
}

/** The whole-grammar phrases: one per choice, so a translator never sees a glued fragment. */
function reminderDaysPhrase(dueInDays: number): string {
  const table = ar.automation.reminderDue as Record<string, string>;
  return (
    table[String(dueInDays)] ?? fillTemplate(ar.automation.reminderDueOther, { days: dueInDays })
  );
}

function daysLatePhrase(days: number): string {
  const table = ar.automation.daysLatePhrases as Record<string, string>;
  return table[String(days)] ?? fillTemplate(ar.automation.daysLateOther, { days });
}

export function describeTrigger(rule: AutomationRule, context: RuleContext): string {
  switch (rule.triggerType) {
    case 'deal_stage':
      return fillTemplate(ar.automation.triggerPhrases.deal_stage, {
        stage: rule.triggerStageId
          ? stageName(context, rule.triggerStageId)
          : ar.automation.unknownStage,
      });
    case 'lead_created':
      return ar.automation.triggerPhrases.lead_created;
    case 'invoice_overdue':
      return ar.automation.triggerPhrases.invoice_overdue;
  }
}

export function describeCondition(condition: RuleCondition): string {
  switch (condition.kind) {
    case 'deal_amount_at_least':
      return fillTemplate(ar.automation.conditionPhrases.deal_amount_at_least, {
        amount: formatMoneyEGP(condition.amountMinor),
      });
    case 'lead_source_is': {
      const sources = ar.common.sources as Record<string, string>;
      return fillTemplate(ar.automation.conditionPhrases.lead_source_is, {
        source: sources[condition.source] ?? condition.source,
      });
    }
    case 'invoice_days_late_at_least':
      return fillTemplate(ar.automation.conditionPhrases.invoice_days_late_at_least, {
        days: daysLatePhrase(condition.days),
      });
  }
}

export function describeAction(action: RuleAction, context: RuleContext): string {
  switch (action.kind) {
    case 'create_reminder':
      return fillTemplate(ar.automation.actionPhrases.create_reminder, {
        days: reminderDaysPhrase(action.dueInDays),
      });
    case 'assign_owner':
      return fillTemplate(ar.automation.actionPhrases.assign_owner, {
        member: memberName(context, action.userId),
      });
    case 'move_stage':
      return fillTemplate(ar.automation.actionPhrases.move_stage, {
        stage: stageName(context, action.stageId),
      });
  }
}

/** The one-line rule in plain Arabic, used on the list and under the form. */
export function describeRule(rule: AutomationRule, context: RuleContext): string {
  const parts = [describeTrigger(rule, context)];
  if (rule.condition) parts.push(describeCondition(rule.condition));
  for (const action of rule.actions) parts.push(describeAction(action, context));
  return parts.join(ar.common.listSeparator);
}
