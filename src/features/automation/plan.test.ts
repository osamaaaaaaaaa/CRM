import { describe, expect, it } from 'vitest';
import { actionsFor, conditionMatches, dedupeKeyFor, planRuns, triggerMatches } from './plan';
import type { AutomationCandidate, AutomationRule } from './types';

const STAGE_A = '11111111-1111-1111-1111-111111111111';
const STAGE_B = '22222222-2222-2222-2222-222222222222';
const USER = '33333333-3333-3333-3333-333333333333';

function rule(overrides: Partial<AutomationRule> = {}): AutomationRule {
  return {
    id: 'rule-1',
    name: 'متابعة العرض',
    isActive: true,
    triggerType: 'deal_stage',
    triggerStageId: STAGE_A,
    condition: null,
    actions: [{ kind: 'create_reminder', dueInDays: 3 }],
    createdAt: '2026-12-15T00:00:00.000Z',
    createdBy: USER,
    ...overrides,
  };
}

function deal(overrides: Partial<AutomationCandidate> = {}): AutomationCandidate {
  return {
    recordType: 'deal',
    recordId: 'deal-1',
    label: 'عرض سعر شركة النور',
    amountMinor: 5_000_000,
    source: null,
    daysLate: null,
    stageId: STAGE_A,
    createdAt: '2026-12-15T10:00:00.000Z',
    ownerId: null,
    links: { leadId: null, dealId: 'deal-1', contactId: null, companyId: null },
    ...overrides,
  };
}

function lead(overrides: Partial<AutomationCandidate> = {}): AutomationCandidate {
  return {
    recordType: 'lead',
    recordId: 'lead-1',
    label: 'أحمد سعيد',
    amountMinor: null,
    source: 'facebook',
    daysLate: null,
    stageId: null,
    createdAt: '2026-12-15T10:00:00.000Z',
    ownerId: null,
    links: { leadId: 'lead-1', dealId: null, contactId: null, companyId: null },
    ...overrides,
  };
}

function invoice(overrides: Partial<AutomationCandidate> = {}): AutomationCandidate {
  return {
    recordType: 'invoice',
    recordId: 'invoice-1',
    label: 'INV-2026-0007',
    amountMinor: 1_000_000,
    source: null,
    daysLate: 9,
    stageId: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    ownerId: null,
    links: { leadId: null, dealId: null, contactId: null, companyId: null },
    ...overrides,
  };
}

describe('triggerMatches', () => {
  it('fires a deal rule only for a deal sitting in the rule stage', () => {
    expect(triggerMatches(rule(), deal())).toBe(true);
    expect(triggerMatches(rule(), deal({ stageId: STAGE_B }))).toBe(false);
    expect(triggerMatches(rule(), lead())).toBe(false);
  });

  it('never fires a lead rule on leads that existed before the rule was written', () => {
    const leadRule = rule({ triggerType: 'lead_created', triggerStageId: null });
    expect(triggerMatches(leadRule, lead({ createdAt: '2026-12-15T10:00:00.000Z' }))).toBe(true);
    expect(triggerMatches(leadRule, lead({ createdAt: '2026-12-14T10:00:00.000Z' }))).toBe(false);
  });

  it('fires an overdue rule only on an invoice that is actually late', () => {
    const invoiceRule = rule({ triggerType: 'invoice_overdue', triggerStageId: null });
    expect(triggerMatches(invoiceRule, invoice())).toBe(true);
    expect(triggerMatches(invoiceRule, invoice({ daysLate: null }))).toBe(false);
    expect(triggerMatches(invoiceRule, deal())).toBe(false);
  });
});

describe('conditionMatches', () => {
  it('treats no condition as always true', () => {
    expect(conditionMatches(null, deal())).toBe(true);
  });

  it('compares the amount in piastres', () => {
    const condition = { kind: 'deal_amount_at_least' as const, amountMinor: 5_000_000 };
    expect(conditionMatches(condition, deal({ amountMinor: 5_000_000 }))).toBe(true);
    expect(conditionMatches(condition, deal({ amountMinor: 4_999_999 }))).toBe(false);
    expect(conditionMatches(condition, deal({ amountMinor: null }))).toBe(false);
  });

  it('matches the lead source key and the days late', () => {
    expect(
      conditionMatches({ kind: 'lead_source_is', source: 'facebook' }, lead({ source: 'facebook' }))
    ).toBe(true);
    expect(
      conditionMatches({ kind: 'lead_source_is', source: 'facebook' }, lead({ source: 'website' }))
    ).toBe(false);
    expect(conditionMatches({ kind: 'invoice_days_late_at_least', days: 7 }, invoice())).toBe(true);
    expect(
      conditionMatches({ kind: 'invoice_days_late_at_least', days: 30 }, invoice({ daysLate: 9 }))
    ).toBe(false);
  });
});

describe('actionsFor', () => {
  it('drops a stage move on a record that has no stage', () => {
    const mixed = rule({
      triggerType: 'lead_created',
      triggerStageId: null,
      actions: [
        { kind: 'create_reminder', dueInDays: 1 },
        { kind: 'move_stage', stageId: STAGE_B },
      ],
    });
    expect(actionsFor(mixed, lead()).map((action) => action.kind)).toEqual(['create_reminder']);
    expect(actionsFor(mixed, deal()).map((action) => action.kind)).toEqual([
      'create_reminder',
      'move_stage',
    ]);
  });
});

describe('planRuns', () => {
  it('plans one run per matching record and skips the ones already logged', () => {
    const doneKeys = new Set<string>([
      `rule-1|${dedupeKeyFor(rule(), deal({ recordId: 'deal-2' }))}`,
    ]);
    const planned = planRuns({
      rules: [rule()],
      candidates: [
        deal({ recordId: 'deal-1' }),
        deal({ recordId: 'deal-2' }),
        deal({ recordId: 'deal-3', stageId: STAGE_B }),
      ],
      doneKeys,
    });
    expect(planned.map((run) => run.candidate.recordId)).toEqual(['deal-1']);
    expect(planned[0]?.dedupeKey).toBe(`deal:deal-1:stage:${STAGE_A}`);
  });

  it('ignores a paused rule and a rule whose condition fails', () => {
    const planned = planRuns({
      rules: [
        rule({ isActive: false }),
        rule({ id: 'rule-2', condition: { kind: 'deal_amount_at_least', amountMinor: 9_000_000 } }),
      ],
      candidates: [deal()],
      doneKeys: new Set<string>(),
    });
    expect(planned).toEqual([]);
  });

  it('keeps two rules independent on the same record', () => {
    const planned = planRuns({
      rules: [rule(), rule({ id: 'rule-2' })],
      candidates: [deal()],
      doneKeys: new Set<string>(),
    });
    expect(planned).toHaveLength(2);
    expect(new Set(planned.map((run) => run.rule.id))).toEqual(new Set(['rule-1', 'rule-2']));
  });
});
