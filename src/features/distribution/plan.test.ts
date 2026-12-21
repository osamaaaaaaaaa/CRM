import { describe, expect, it } from 'vitest';
import { assignmentFor, mappingFor, normaliseValue, ruleField, ruleValue } from './plan';
import type { DistributionRuleRow, RotationMember } from './types';

function member(userId: string, position: number): RotationMember {
  return {
    user_id: userId,
    email: `${userId}@example.com`,
    role: 'sales',
    rotation_position: position,
  };
}

function rule(
  kind: 'source' | 'area',
  value: string,
  userId: string,
  eligible = true
): DistributionRuleRow {
  return {
    id: `${kind}-${value}`,
    rule_kind: kind,
    match_value: value,
    user_id: userId,
    email: `${userId}@example.com`,
    eligible,
  };
}

const MEMBERS = [member('a', 1), member('b', 2)];
const RULES = [rule('source', 'facebook', 'b'), rule('area', 'المعادي', 'a')];

describe('normaliseValue', () => {
  it('trims and folds case, the way the database stores a mapping', () => {
    expect(normaliseValue('  Facebook ')).toBe('facebook');
    expect(normaliseValue(null)).toBe('');
    expect(normaliseValue('المعادي')).toBe('المعادي');
  });
});

describe('ruleField and ruleValue', () => {
  it('reads the source for the by-source rule and the city for the by-area rule', () => {
    expect(ruleField('by_source')).toBe('source');
    expect(ruleField('by_area')).toBe('area');
    expect(ruleField('round_robin')).toBeNull();

    expect(ruleValue('by_source', { source: 'Facebook', city: 'المعادي' })).toBe('facebook');
    expect(ruleValue('by_area', { source: 'Facebook', city: 'المعادي' })).toBe('المعادي');
  });
});

describe('mappingFor', () => {
  it('matches an exact value, ignoring case and padding', () => {
    expect(mappingFor('by_source', RULES, { source: ' FACEBOOK ', city: null })?.user_id).toBe('b');
  });

  it('does not match a different value', () => {
    expect(mappingFor('by_source', RULES, { source: 'instagram', city: null })).toBeNull();
  });

  it('does not match a mapping that belongs to the other rule', () => {
    expect(mappingFor('by_area', RULES, { source: 'facebook', city: null })).toBeNull();
  });

  it('skips a mapping whose member can no longer take a lead', () => {
    const dead = [rule('source', 'facebook', 'b', false)];
    expect(mappingFor('by_source', dead, { source: 'facebook', city: null })).toBeNull();
  });

  it('never matches on an empty lead value', () => {
    expect(mappingFor('by_source', RULES, { source: '', city: null })).toBeNull();
    expect(mappingFor('by_area', RULES, { source: null, city: '  ' })).toBeNull();
  });
});

describe('assignmentFor', () => {
  it('gives a mapped lead to the mapped member and says which rule did it', () => {
    expect(
      assignmentFor('by_source', RULES, MEMBERS, 'a', { source: 'facebook', city: null })
    ).toEqual({ userId: 'b', reason: 'by_source', matched: 'facebook' });
  });

  it('falls back to the rotation for an unmapped value', () => {
    expect(
      assignmentFor('by_source', RULES, MEMBERS, 'a', { source: 'instagram', city: null })
    ).toEqual({ userId: 'b', reason: 'round_robin', matched: null });
  });

  it('ignores the mappings entirely under the round-robin rule', () => {
    expect(
      assignmentFor('round_robin', RULES, MEMBERS, null, { source: 'facebook', city: null })
    ).toEqual({ userId: 'a', reason: 'round_robin', matched: null });
  });

  it('wraps the rotation when the last assigned member was the last in order', () => {
    expect(
      assignmentFor('round_robin', [], MEMBERS, 'b', { source: null, city: null })?.userId
    ).toBe('a');
  });

  it('returns null when nobody is eligible', () => {
    expect(
      assignmentFor('round_robin', [], [], null, { source: 'facebook', city: null })
    ).toBeNull();
    expect(assignmentFor('by_source', RULES, [], null, { source: 'facebook', city: null })).toEqual(
      {
        userId: 'b',
        reason: 'by_source',
        matched: 'facebook',
      }
    );
  });
});
