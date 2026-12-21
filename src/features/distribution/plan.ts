/**
 * Who gets the next lead, and why — the browser's copy of the rule the database applies.
 *
 * The decision itself is made in the database, inside the trigger that fills an empty owner on a
 * new lead (`private.pick_lead_owner`). This module exists so the settings screen can say, before
 * a lead arrives, who would get it and on what basis; it must therefore read the rule the same
 * way. Both sides: a mapping matches the lead's value trimmed and case-folded, an exact match
 * only, and anything unmatched falls to the rotation without spending a turn in it.
 */
import { nextInRotation } from './rotation';
import type {
  DistributionRuleField,
  DistributionRuleKind,
  DistributionRuleRow,
  RotationMember,
} from './types';

export interface LeadValueFacts {
  source: string | null;
  city: string | null;
}

export interface NextAssignment {
  userId: string;
  reason: DistributionRuleKind;
  /** The mapped value that matched, for a rule assignment; null for the rotation. */
  matched: string | null;
}

/** The same normalisation the database trigger stores and compares. */
export function normaliseValue(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

/** The lead column a rule reads. */
export function ruleField(rule: DistributionRuleKind): DistributionRuleField | null {
  if (rule === 'by_source') return 'source';
  if (rule === 'by_area') return 'area';
  return null;
}

/** The lead value a rule reads, already normalised. */
export function ruleValue(rule: DistributionRuleKind, lead: LeadValueFacts): string {
  return normaliseValue(rule === 'by_source' ? lead.source : lead.city);
}

/**
 * The mapping that would take this lead, if any. A mapping whose member is no longer eligible
 * is skipped, exactly as the database skips it.
 */
export function mappingFor(
  rule: DistributionRuleKind,
  rules: readonly DistributionRuleRow[],
  lead: LeadValueFacts
): DistributionRuleRow | null {
  const field = ruleField(rule);
  if (!field) return null;

  const value = ruleValue(rule, lead);
  if (value === '') return null;

  return (
    rules.find(
      (row) => row.rule_kind === field && row.eligible && normaliseValue(row.match_value) === value
    ) ?? null
  );
}

/**
 * The whole decision for one hypothetical lead: the mapping when the chosen rule finds one,
 * the rotation otherwise, and null when nobody is eligible for either.
 */
export function assignmentFor(
  rule: DistributionRuleKind,
  rules: readonly DistributionRuleRow[],
  members: readonly RotationMember[],
  lastAssignedUserId: string | null,
  lead: LeadValueFacts
): NextAssignment | null {
  const mapping = mappingFor(rule, rules, lead);
  if (mapping) {
    return { userId: mapping.user_id, reason: rule, matched: normaliseValue(mapping.match_value) };
  }

  const next = nextInRotation([...members], lastAssignedUserId);
  if (!next) return null;

  return { userId: next.user_id, reason: 'round_robin', matched: null };
}

/** Who the rotation would hand the next unmatched lead to. */
export function rotationFallback(
  members: readonly RotationMember[],
  lastAssignedUserId: string | null
): RotationMember | null {
  return nextInRotation([...members], lastAssignedUserId);
}
