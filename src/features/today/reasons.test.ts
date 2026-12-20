import { describe, expect, it } from 'vitest';
import {
  cairoDaysSince,
  describeDealStill,
  describeInvoiceReason,
  describeReason,
  dealStillDays,
  leadReason,
  leadScore,
  type LeadFacts,
} from './reasons';

const NOW = new Date('2026-12-20T09:00:00+02:00');

function facts(overrides: Partial<LeadFacts> = {}): LeadFacts {
  return {
    id: 'lead-1',
    name: 'محمد سعيد',
    phone: '+201000000000',
    whatsapp: null,
    priority: 'medium',
    status: 'contacted',
    createdAt: '2026-12-01T10:00:00+02:00',
    nextFollowUpAt: null,
    lastContactAt: '2026-12-18T10:00:00+02:00',
    recentOutcomes: ['answered'],
    contactCount: 3,
    completedVisits: 0,
    lastVisitAt: null,
    quote: null,
    ...overrides,
  };
}

describe('cairoDaysSince', () => {
  it('counts calendar days, so last night is one day, not ten hours', () => {
    expect(cairoDaysSince('2026-12-19T23:30:00+02:00', NOW)).toBe(1);
  });
});

describe('leadReason', () => {
  it('puts a quotation nobody answered at the top of the reasons', () => {
    const reason = leadReason(
      facts({
        quote: { number: 'Q-104', issuedAt: '2026-12-14T00:00:00', totalMinor: 1_000_000 },
        lastContactAt: '2026-12-13T10:00:00+02:00',
        nextFollowUpAt: '2026-12-16T09:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toEqual({ kind: 'quote_silent', days: 6, quoteNumber: 'Q-104' });
    expect(describeReason(reason!)).toContain('Q-104');
  });

  it('does not call a quotation silent when someone spoke after it', () => {
    const reason = leadReason(
      facts({
        quote: { number: 'Q-104', issuedAt: '2026-12-14T00:00:00', totalMinor: 1_000_000 },
        lastContactAt: '2026-12-18T10:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toBeNull();
  });

  it('names a follow-up date that passed with nothing after it', () => {
    const reason = leadReason(
      facts({
        nextFollowUpAt: '2026-12-17T09:00:00+02:00',
        lastContactAt: '2026-12-15T10:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toEqual({ kind: 'follow_up_overdue', days: 3 });
    expect(describeReason(reason!)).toContain('٣ أيام');
  });

  it('drops the follow-up once someone contacted the lead after its date', () => {
    const reason = leadReason(
      facts({
        nextFollowUpAt: '2026-12-17T09:00:00+02:00',
        lastContactAt: '2026-12-19T10:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toBeNull();
  });

  it('keeps a follow-up booked for today on the list', () => {
    const reason = leadReason(
      facts({ nextFollowUpAt: '2026-12-20T08:00:00+02:00', lastContactAt: null }),
      NOW
    );
    expect(reason).toEqual({ kind: 'follow_up_today', days: 0 });
  });

  it('remembers that the customer asked for a callback', () => {
    const reason = leadReason(
      facts({
        recentOutcomes: ['callback', 'answered'],
        lastContactAt: '2026-12-17T10:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toEqual({ kind: 'callback_promised', days: 3 });
  });

  it('counts the run of calls nobody answered', () => {
    const reason = leadReason(
      facts({
        recentOutcomes: ['no_answer', 'no_answer', 'answered'],
        lastContactAt: '2026-12-18T10:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toEqual({ kind: 'no_answer_repeat', days: 2, attempts: 2 });
    expect(describeReason(reason!)).toContain('محاولتين');
  });

  it('follows up a visit that ended in silence', () => {
    const reason = leadReason(
      facts({
        completedVisits: 2,
        lastVisitAt: '2026-12-15T12:00:00+02:00',
        lastContactAt: '2026-12-14T12:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toEqual({ kind: 'visit_silent', days: 5, visits: 2 });
    expect(describeReason(reason!)).toContain('وحدتين');
  });

  it('does not nag about a visit someone followed up', () => {
    const reason = leadReason(
      facts({
        completedVisits: 1,
        lastVisitAt: '2026-12-15T12:00:00+02:00',
        lastContactAt: '2026-12-16T12:00:00+02:00',
      }),
      NOW
    );
    expect(reason).toBeNull();
  });

  it('flags a lead nobody has ever called, whatever its age', () => {
    const reason = leadReason(
      facts({
        createdAt: '2026-12-18T10:00:00+02:00',
        lastContactAt: null,
        contactCount: 0,
        recentOutcomes: [],
      }),
      NOW
    );
    expect(reason).toEqual({ kind: 'awaiting_first_call', days: 2 });
    expect(describeReason(reason!)).toContain('يومين');
  });

  it('flags a lead that arrived this morning, because nobody has called it yet', () => {
    const reason = leadReason(
      facts({
        createdAt: '2026-12-20T08:00:00+02:00',
        lastContactAt: null,
        contactCount: 0,
        recentOutcomes: [],
      }),
      NOW
    );
    expect(reason).toEqual({ kind: 'awaiting_first_call', days: 0 });
    expect(describeReason(reason!)).toContain('النهاردة');
  });

  it('keeps a lead with a follow-up booked for a later day off the list', () => {
    const reason = leadReason(
      facts({
        status: 'new',
        createdAt: '2026-12-18T10:00:00+02:00',
        nextFollowUpAt: '2026-12-23T09:00:00+02:00',
        lastContactAt: null,
        contactCount: 0,
        recentOutcomes: [],
      }),
      NOW
    );
    expect(reason).toBeNull();
  });

  it('does not treat a qualified lead with no calls as waiting for its first one', () => {
    const reason = leadReason(
      facts({
        status: 'qualified',
        createdAt: '2026-12-18T10:00:00+02:00',
        lastContactAt: null,
        contactCount: 0,
        recentOutcomes: [],
      }),
      NOW
    );
    expect(reason).toBeNull();
  });

  it('gives no row at all when the records hold nothing to act on', () => {
    expect(leadReason(facts(), NOW)).toBeNull();
  });
});

describe('leadScore', () => {
  it('keeps the reasons in their own order at similar silence', () => {
    const quote = leadScore({ kind: 'quote_silent', days: 4 }, facts());
    const late = leadScore({ kind: 'follow_up_overdue', days: 3 }, facts());
    const fresh = leadScore({ kind: 'awaiting_first_call', days: 3 }, facts());
    expect(quote).toBeGreaterThan(late);
    expect(late).toBeGreaterThan(fresh);
  });

  it('lets two weeks of silence overturn a tier, but not a fortnight of nothing', () => {
    const monthLate = leadScore({ kind: 'follow_up_overdue', days: 30 }, facts());
    const quoteLastWeek = leadScore({ kind: 'quote_silent', days: 4 }, facts());
    const quoteMonth = leadScore({ kind: 'quote_silent', days: 30 }, facts());
    expect(monthLate).toBeGreaterThan(quoteLastWeek);
    expect(quoteMonth).toBeGreaterThan(monthLate);
  });

  it('lets priority break a tie inside a tier and never cross a tier', () => {
    const urgent = leadScore({ kind: 'awaiting_first_call', days: 2 }, facts({ priority: 'high' }));
    const normal = leadScore({ kind: 'awaiting_first_call', days: 2 }, facts());
    const nextTier = leadScore({ kind: 'callback_promised', days: 2 }, facts());
    expect(urgent).toBeGreaterThan(normal);
    expect(urgent).toBeLessThan(nextTier);
  });
});

describe('deals and invoices', () => {
  it('measures a deal from the later of its edit and its last touch', () => {
    expect(dealStillDays('2026-12-01T10:00:00+02:00', '2026-12-18T10:00:00+02:00', NOW)).toBe(2);
    expect(dealStillDays('2026-12-01T10:00:00+02:00', null, NOW)).toBe(19);
  });

  it('says how long a deal has stood still', () => {
    expect(describeDealStill(9)).toContain('٩ أيام');
  });

  it('names the invoice and the delay when one invoice is late', () => {
    expect(describeInvoiceReason('INV-77', 12, 1)).toContain('INV-77');
    expect(describeInvoiceReason('INV-77', 2, 1)).toContain('يومين');
  });

  it('counts the invoices when a customer owes on more than one', () => {
    expect(describeInvoiceReason('INV-77', 30, 3)).toContain('٣');
  });
});
