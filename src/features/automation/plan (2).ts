import type {
  AutomationCandidate,
  AutomationRule,
  PlannedRun,
  RuleAction,
  RuleCondition,
} from './types';

/**
 * Planning is pure: rules plus the records the app already holds go in, the runs that
 * should happen come out. Nothing here talks to the network, so the decision of what a
 * rule would do is testable without a database, and the runner only has to execute.
 */

/** The event key a rule may act on once. Re-entering the same stage is the same event. */
export function dedupeKeyFor(rule: AutomationRule, candidate: AutomationCandidate): string {
  switch (rule.triggerType) {
    case 'deal_stage':
      return `deal:${candidate.recordId}:stage:${candidate.stageId ?? ''}`;
    case 'lead_created':
      return `lead:${candidate.recordId}`;
    case 'invoice_overdue':
      return `invoice:${candidate.recordId}`;
  }
}

export function triggerMatches(rule: AutomationRule, candidate: AutomationCandidate): boolean {
  switch (rule.triggerType) {
    case 'deal_stage':
      return (
        candidate.recordType === 'deal' &&
        candidate.stageId !== null &&
        candidate.stageId === rule.triggerStageId
      );
    case 'lead_created':
      // A rule never reaches backwards: leads that existed before it was written are not
      // new leads, and a catch-up pass must not flood the tenant with old records.
      return candidate.recordType === 'lead' && candidate.createdAt >= rule.createdAt;
    case 'invoice_overdue':
      return candidate.recordType === 'invoice' && candidate.daysLate !== null;
  }
}

export function conditionMatches(
  condition: RuleCondition | null,
  candidate: AutomationCandidate
): boolean {
  if (!condition) return true;
  switch (condition.kind) {
    case 'deal_amount_at_least':
      return candidate.amountMinor !== null && candidate.amountMinor >= condition.amountMinor;
    case 'lead_source_is':
      return candidate.source !== null && candidate.source === condition.source;
    case 'invoice_days_late_at_least':
      return candidate.daysLate !== null && candidate.daysLate >= condition.days;
  }
}

/** Moving a stage only means something on a deal; the other records keep the rest. */
export function actionsFor(rule: AutomationRule, candidate: AutomationCandidate): RuleAction[] {
  return rule.actions.filter(
    (action) => action.kind !== 'move_stage' || candidate.recordType === 'deal'
  );
}

export interface PlanInput {
  rules: AutomationRule[];
  candidates: AutomationCandidate[];
  /** `ruleId|dedupeKey` for every run the tenant already logged. */
  doneKeys: ReadonlySet<string>;
}

export function planRuns({ rules, candidates, doneKeys }: PlanInput): PlannedRun[] {
  const planned: PlannedRun[] = [];

  for (const rule of rules) {
    if (!rule.isActive) continue;
    for (const candidate of candidates) {
      if (!triggerMatches(rule, candidate)) continue;
      if (!conditionMatches(rule.condition, candidate)) continue;

      const dedupeKey = dedupeKeyFor(rule, candidate);
      if (doneKeys.has(`${rule.id}|${dedupeKey}`)) continue;

      const actions = actionsFor(rule, candidate);
      if (actions.length === 0) continue;

      planned.push({ rule, candidate, dedupeKey, actions });
    }
  }

  return planned;
}
