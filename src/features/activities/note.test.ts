import { describe, expect, it } from 'vitest';
import { activitiesFor, activityText, buildNoteInput, groupByDay, NOTE_SUBJECT_MAX } from './note';
import type { Activity } from './types';

function activity(overrides: Partial<Activity>): Activity {
  return {
    id: 'a1',
    tenant_id: 't1',
    kind: 'note',
    subject: 'ملاحظة',
    description: null,
    due_at: null,
    completed_at: null,
    outcome: null,
    priority: 'medium',
    lead_id: null,
    deal_id: null,
    contact_id: null,
    company_id: null,
    assigned_to: null,
    created_by: 'u1',
    created_at: '2026-12-17T09:00:00+00:00',
    updated_at: '2026-12-17T09:00:00+00:00',
    ...overrides,
  };
}

describe('buildNoteInput', () => {
  it('writes a note on the record with the whole text as the body', () => {
    const input = buildNoteInput('  العميل لم يرد  ', { leadId: 'lead-1' });
    expect(input).toEqual({
      kind: 'note',
      subject: 'العميل لم يرد',
      description: 'العميل لم يرد',
      lead_id: 'lead-1',
      deal_id: null,
      contact_id: null,
    });
  });

  it('files a multi-line note under its first line and keeps the rest in the body', () => {
    const input = buildNoteInput('اتواصلت معاه\nوقال هيبعت العرض بكرة', { dealId: 'deal-1' });
    expect(input?.subject).toBe('اتواصلت معاه');
    expect(input?.description).toBe('اتواصلت معاه\nوقال هيبعت العرض بكرة');
    expect(input?.deal_id).toBe('deal-1');
  });

  it('caps the subject at the column limit without touching the body', () => {
    const long = 'ا'.repeat(260);
    const input = buildNoteInput(long, { contactId: 'c1' });
    expect(input?.subject).toHaveLength(NOTE_SUBJECT_MAX);
    expect(input?.description).toBe(long);
  });

  it('writes nothing for a box holding only whitespace', () => {
    expect(buildNoteInput('   \n  ', { leadId: 'lead-1' })).toBeNull();
    expect(buildNoteInput('', { leadId: 'lead-1' })).toBeNull();
  });

  it('never sets two records at once', () => {
    const input = buildNoteInput('ملاحظة', { leadId: 'lead-1' });
    expect(input?.deal_id).toBeNull();
    expect(input?.contact_id).toBeNull();
  });
});

describe('activityText', () => {
  it('prints a note once, not its subject and then its body', () => {
    expect(activityText('العميل لم يرد', 'العميل لم يرد')).toEqual({
      title: null,
      body: 'العميل لم يرد',
    });
  });

  it('keeps the subject of a call or a meeting as the title', () => {
    expect(activityText('مكالمة متابعة', 'اتكلمنا عن السعر')).toEqual({
      title: 'مكالمة متابعة',
      body: 'اتكلمنا عن السعر',
    });
  });

  it('falls back to the subject when there is no body', () => {
    expect(activityText('زيارة المعرض', null)).toEqual({ title: null, body: 'زيارة المعرض' });
    expect(activityText('زيارة المعرض', '   ')).toEqual({ title: null, body: 'زيارة المعرض' });
  });
});

describe('activitiesFor', () => {
  const rows = [
    activity({ id: 'old', lead_id: 'lead-1', created_at: '2026-12-15T09:00:00+00:00' }),
    activity({ id: 'new', lead_id: 'lead-1', created_at: '2026-12-17T09:00:00+00:00' }),
    activity({ id: 'other', lead_id: 'lead-2', created_at: '2026-12-16T09:00:00+00:00' }),
    activity({ id: 'deal', deal_id: 'deal-1', created_at: '2026-12-16T09:00:00+00:00' }),
  ];

  it('keeps only the record it was asked for, newest first', () => {
    expect(activitiesFor(rows, 'lead', 'lead-1').map((row) => row.id)).toEqual(['new', 'old']);
  });

  it('reads the deal column for a deal and the contact column for a contact', () => {
    expect(activitiesFor(rows, 'deal', 'deal-1').map((row) => row.id)).toEqual(['deal']);
    expect(activitiesFor(rows, 'contact', 'contact-1')).toEqual([]);
  });
});

describe('groupByDay', () => {
  it('puts the entries of one Cairo day under one heading, newest day first', () => {
    const rows = [
      activity({ id: 'late', created_at: '2026-12-17T20:00:00+02:00' }),
      activity({ id: 'early', created_at: '2026-12-17T09:00:00+02:00' }),
      activity({ id: 'yesterday', created_at: '2026-12-16T09:00:00+02:00' }),
    ];
    const days = groupByDay(rows);
    expect(days.map((day) => day.rows.map((row) => row.id))).toEqual([
      ['late', 'early'],
      ['yesterday'],
    ]);
  });

  it('keeps an entry just after Cairo midnight on its own day', () => {
    // Rows arrive newest first, as `activitiesFor` hands them over.
    const rows = [
      activity({ id: 'after', created_at: '2026-12-17T00:30:00+02:00' }),
      activity({ id: 'before', created_at: '2026-12-16T23:30:00+02:00' }),
    ];
    expect(groupByDay(rows).map((day) => day.rows.map((row) => row.id))).toEqual([
      ['after'],
      ['before'],
    ]);
  });

  it('has no headings for an empty log', () => {
    expect(groupByDay([])).toEqual([]);
  });
});
