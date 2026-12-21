import { supabase } from '../../lib/supabase';
import { callRpc } from '../../lib/rpc';
import type {
  DistributionOverview,
  DistributionRuleField,
  DistributionRuleKind,
  DistributionRuleRow,
  LeadDistribution,
  LeadDistributionInfo,
  RotationMember,
} from './types';

const DEFAULT_OVERVIEW: DistributionOverview = {
  enabled: false,
  rule: 'round_robin',
  last_assigned_user_id: null,
  assigned_count: 0,
};

export async function getLeadDistribution(): Promise<LeadDistribution | null> {
  const { data, error } = await supabase.from('lead_distribution').select('*').maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveLeadDistribution(enabled: boolean): Promise<void> {
  const { error } = await supabase
    .from('lead_distribution')
    .upsert({ enabled }, { onConflict: 'tenant_id' });

  if (error) throw error;
}

export async function listRotationMembers(): Promise<RotationMember[]> {
  const { data, error } = await supabase.rpc('list_distribution_members');
  if (error) throw error;
  return data;
}

/** The manual re-roll. Returns the user the lead went to, or null when nobody is eligible. */
export async function assignLeadOwner(leadId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('assign_lead_owner', { p_lead_id: leadId });
  if (error) throw error;
  return data ?? null;
}

/** The switch, the chosen rule and the counters in one call, so the screen has one truth. */
export async function getDistributionOverview(): Promise<DistributionOverview> {
  const rows = await callRpc<DistributionOverview[]>('distribution_overview');
  return rows?.[0] ?? DEFAULT_OVERVIEW;
}

export async function listDistributionRules(): Promise<DistributionRuleRow[]> {
  const rows = await callRpc<DistributionRuleRow[]>('list_distribution_rules');
  return rows ?? [];
}

export async function setDistributionRuleKind(rule: DistributionRuleKind): Promise<void> {
  await callRpc('set_distribution_rule_kind', { p_rule: rule });
}

export async function saveDistributionRule(
  kind: DistributionRuleField,
  value: string,
  userId: string
): Promise<void> {
  await callRpc('set_distribution_rule', {
    p_rule_kind: kind,
    p_match_value: value,
    p_user_id: userId,
  });
}

export async function removeDistributionRule(id: string): Promise<void> {
  await callRpc('remove_distribution_rule', { p_id: id });
}

export async function getLeadDistributionInfo(
  leadId: string
): Promise<LeadDistributionInfo | null> {
  const rows = await callRpc<LeadDistributionInfo[]>('lead_distribution_info', {
    p_lead_id: leadId,
  });
  return rows?.[0] ?? null;
}
