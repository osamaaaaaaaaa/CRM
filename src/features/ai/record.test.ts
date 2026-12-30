import { describe, expect, it } from 'vitest';
import type { Activity } from '../activities/types';
import type { Deal, PipelineStage } from '../deals/types';
import type { Lead } from '../leads/types';
import { buildDealSnapshot, buildLeadSnapshot } from './record';

const NOW = Date.parse('2026-12-15T12:00:00+02:00');

function lead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead-1',
    tenant_id: 'tenant-1',
    created_by: 'user-1',
    owner_id: null,
    name: 'أحمد سمير',
    company_name: 'النور للتوريدات',
    job_title: 'مدير مشتريات',
    phone: '01012345678',
    whatsapp: null,
    email: 'ahmed@example.com',
    city: 'cairo',
    source: 'whatsapp',
    status: 'contacted',
    priority: 'high',
    amount_minor: 2_500_000,
    currency: 'EGP',
    next_follow_up_at: '2026-12-16T09:00:00+02:00',
    lost_reason: null,
    notes: 'محتاج عرض سعر',
    converted_contact_id: null,
    campaign_name: null,
    interested_project_id: null,
    interested_developer: null,
    purpose: null,
    purchase_timeline: null,
    heat: 'warm',
    payment_method: null,
    down_payment_minor: null,
    monthly_installment_minor: null,
    preferred_contact: null,
    preferred_contact_time: null,
    residence_country: null,
    nationality: null,
    created_at: '2026-12-10T12:00:00+02:00',
    updated_at: '2026-12-14T12:00:00+02:00',
    ...overrides,
  };
}

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'activity-1',
    tenant_id: 'tenant-1',
    created_by: 'user-1',
    assigned_to: null,
    lead_id: 'lead-1',
    deal_id: null,
    contact_id: null,
    company_id: null,
    kind: 'call',
    subject: 'مكالمة أولى',
    description: null,
    due_at: '2026-12-14T10:00:00+02:00',
    completed_at: null,
    outcome: null,
    priority: 'medium',
    created_at: '2026-12-13T10:00:00+02:00',
    updated_at: '2026-12-13T10:00:00+02:00',
    ...overrides,
  };
}

describe('buildLeadSnapshot', () => {
  it('labels the record in Arabic and keeps the money as written', () => {
    const snapshot = buildLeadSnapshot(lead(), [], NOW);

    expect(snapshot.kind).toBe('lead');
    expect(snapshot.name).toBe('أحمد سمير');
    expect(snapshot.stage).toBe('تم التواصل');
    expect(snapshot.priority).toBe('عاجلة');
    expect(snapshot.source).toBe('واتساب مباشر');
    expect(snapshot.phone).toBe('01012345678');
    expect(snapshot.amount).toContain('25,000');
    expect(snapshot.daysOpen).toBe(5);
  });

  it('prefers the WhatsApp number when the lead has one', () => {
    expect(buildLeadSnapshot(lead({ whatsapp: '01111111111' }), [], NOW).phone).toBe('01111111111');
  });

  it('keeps only this lead activities, newest first, at most six', () => {
    const activities = [
      activity({ id: 'a1', due_at: '2026-12-12T10:00:00+02:00', subject: 'قديمة' }),
      activity({ id: 'a2', due_at: '2026-12-15T10:00:00+02:00', subject: 'أحدث' }),
      activity({ id: 'a3', lead_id: 'lead-2', subject: 'ليد تاني' }),
      activity({ id: 'a4', due_at: '2026-12-13T10:00:00+02:00', subject: 'وسط' }),
      activity({ id: 'a5', due_at: null, created_at: '2026-12-11T10:00:00+02:00' }),
      activity({ id: 'a6', due_at: '2026-12-09T10:00:00+02:00' }),
      activity({ id: 'a7', due_at: '2026-12-08T10:00:00+02:00' }),
      activity({ id: 'a8', due_at: '2026-12-07T10:00:00+02:00' }),
    ];

    const snapshot = buildLeadSnapshot(lead(), activities, NOW);

    expect(snapshot.activities).toHaveLength(6);
    expect(snapshot.activities[0]?.subject).toBe('أحدث');
    expect(snapshot.activities.map((a) => a.subject)).not.toContain('ليد تاني');
  });

  it('marks a finished activity as done', () => {
    const snapshot = buildLeadSnapshot(
      lead(),
      [activity({ completed_at: '2026-12-14T11:00:00+02:00' })],
      NOW
    );
    expect(snapshot.activities[0]?.done).toBe(true);
  });

  it('cuts a long note down to 600 characters', () => {
    const snapshot = buildLeadSnapshot(lead({ notes: 'x'.repeat(900) }), [], NOW);
    expect(snapshot.notes).toHaveLength(600);
  });

  it('leaves absent fields null instead of inventing them', () => {
    const snapshot = buildLeadSnapshot(
      lead({ source: null, email: null, notes: null, amount_minor: null, next_follow_up_at: null }),
      [],
      NOW
    );
    expect(snapshot.source).toBeNull();
    expect(snapshot.email).toBeNull();
    expect(snapshot.notes).toBeNull();
    expect(snapshot.amount).toBeNull();
    expect(snapshot.nextFollowUp).toBeNull();
  });
});

function deal(overrides: Partial<Deal> = {}): Deal {
  return {
    id: 'deal-1',
    tenant_id: 'tenant-1',
    created_by: 'user-1',
    owner_id: null,
    title: 'توريد أجهزة',
    company_id: null,
    contact_id: null,
    lead_id: 'lead-1',
    stage_id: 'stage-1',
    priority: 'medium',
    amount_minor: 1_000_000,
    currency: 'EGP',
    unit_id: null,
    broker_id: null,
    broker_commission_type: null,
    broker_commission_percent: null,
    broker_commission_minor: null,
    broker_commission_paid: false,
    broker_commission_paid_at: null,
    notes: null,
    created_at: '2026-12-01T12:00:00+02:00',
    updated_at: '2026-12-14T12:00:00+02:00',
    ...overrides,
  } as Deal;
}

const STAGE: PipelineStage = {
  id: 'stage-1',
  tenant_id: 'tenant-1',
  created_by: 'user-1',
  name: 'عرض سعر',
  position: 20,
  probability: 40,
  color: 'sky',
  is_won: false,
  is_lost: false,
  created_at: '2026-12-01T12:00:00+02:00',
  updated_at: '2026-12-01T12:00:00+02:00',
};

describe('buildDealSnapshot', () => {
  it('names the stage with its probability', () => {
    const snapshot = buildDealSnapshot(deal(), STAGE, [], NOW);
    expect(snapshot.kind).toBe('deal');
    expect(snapshot.name).toBe('توريد أجهزة');
    expect(snapshot.stage).toBe('عرض سعر (40%)');
    expect(snapshot.daysOpen).toBe(14);
  });

  it('keeps the deal activities only', () => {
    const snapshot = buildDealSnapshot(
      deal(),
      STAGE,
      [
        activity({ id: 'd1', lead_id: null, deal_id: 'deal-1', subject: 'اجتماع' }),
        activity({ id: 'd2', lead_id: 'lead-1', subject: 'مكالمة على الليد' }),
      ],
      NOW
    );
    expect(snapshot.activities).toHaveLength(1);
    expect(snapshot.activities[0]?.subject).toBe('اجتماع');
  });

  it('survives a stage that is not loaded yet', () => {
    expect(buildDealSnapshot(deal(), undefined, [], NOW).stage).toBeNull();
  });
});
