import { supabase } from '../../lib/supabase';
import { parseRule } from './rules';
import type {
  AutomationRule,
  AutomationRuleInsert,
  AutomationRuleUpdate,
  AutomationRun,
  AutomationRunInsert,
  AutomationRunRow,
  RuleRecordType,
} from './types';

export async function listRules(): Promise<AutomationRule[]> {
  const { data, error } = await supabase
    .from('automation_rules')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data.map(parseRule).filter((rule): rule is AutomationRule => rule !== null);
}

export async function createRule(input: AutomationRuleInsert): Promise<void> {
  const { error } = await supabase.from('automation_rules').insert(input);
  if (error) throw error;
}

export async function updateRule(id: string, patch: AutomationRuleUpdate): Promise<void> {
  const { error } = await supabase.from('automation_rules').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deleteRule(id: string): Promise<void> {
  const { error } = await supabase.from('automation_rules').delete().eq('id', id);
  if (error) throw error;
}

function toRun(row: AutomationRunRow): AutomationRun {
  return {
    id: row.id,
    ruleId: row.rule_id,
    recordType: row.record_type as RuleRecordType,
    recordId: row.record_id,
    recordLabel: row.record_label,
    summary: row.summary,
    status: row.status === 'failed' ? 'failed' : 'done',
    error: row.error,
    createdAt: row.created_at,
  };
}

export async function listRuns(limit = 100): Promise<AutomationRun[]> {
  const { data, error } = await supabase
    .from('automation_runs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data.map(toRun);
}

/** `ruleId|dedupeKey` for every run already logged, so a pass never repeats one. */
export async function listRunKeys(): Promise<string[]> {
  const { data, error } = await supabase
    .from('automation_runs')
    .select('rule_id, dedupe_key')
    .limit(5000);
  if (error) throw error;
  return data.map((row) => `${row.rule_id}|${row.dedupe_key}`);
}

/**
 * Claims one run before acting on it. The unique key (tenant, rule, dedupe key) turns a
 * second claim of the same event into a 23505 instead of a second reminder, so two open
 * tabs cannot both fire the same rule. A null return means another pass already had it.
 */
export async function claimRun(input: AutomationRunInsert): Promise<AutomationRunRow | null> {
  const { data, error } = await supabase
    .from('automation_runs')
    .insert(input)
    .select('*')
    .maybeSingle();
  if (error) {
    if (error.code === '23505') return null;
    throw error;
  }
  return data;
}

export async function finishRun(
  id: string,
  patch: { summary: string; status: 'done' | 'failed'; error: string | null }
): Promise<void> {
  const { error } = await supabase
    .from('automation_runs')
    .update({ summary: patch.summary, status: patch.status, error: patch.error })
    .eq('id', id);
  if (error) throw error;
}

export async function assignRecordOwner(
  recordType: RuleRecordType,
  recordId: string,
  userId: string
): Promise<void> {
  if (recordType === 'deal') {
    const { error } = await supabase.from('deals').update({ owner_id: userId }).eq('id', recordId);
    if (error) throw error;
    return;
  }
  if (recordType === 'lead') {
    const { error } = await supabase.from('leads').update({ owner_id: userId }).eq('id', recordId);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('invoices').update({ owner_id: userId }).eq('id', recordId);
  if (error) throw error;
}

export async function moveDealStage(dealId: string, stageId: string): Promise<void> {
  const { error } = await supabase.from('deals').update({ stage_id: stageId }).eq('id', dealId);
  if (error) throw error;
}
