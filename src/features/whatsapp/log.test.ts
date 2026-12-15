import { describe, expect, it } from 'vitest';
import { ar } from '../../i18n/ar';
import { buildWhatsAppActivity } from './log';
import type { WhatsAppTarget } from './types';

const TARGET: WhatsAppTarget = {
  kind: 'lead',
  recordId: 'lead-1',
  recordName: 'Test Customer',
  customerName: 'Test Customer',
  amountMinor: 100,
  invoiceNumber: null,
  dueDate: null,
  paid: false,
  phones: ['01012345678'],
  leadId: 'lead-1',
  dealId: null,
  contactId: 'contact-1',
  companyId: null,
};

const NOW = new Date('2026-12-15T18:00:00.000Z');

describe('buildWhatsAppActivity', () => {
  it('logs a sent message as a completed whatsapp activity on the record', () => {
    const activity = buildWhatsAppActivity(TARGET, 'Hello there', NOW);

    expect(activity.kind).toBe('whatsapp');
    expect(activity.subject).toBe(ar.whatsapp.activitySubject.replace('{name}', 'Test Customer'));
    expect(activity.description).toBe('Hello there');
    expect(activity.completed_at).toBe(NOW.toISOString());
    expect(activity.due_at).toBeNull();
    expect(activity.lead_id).toBe('lead-1');
    expect(activity.contact_id).toBe('contact-1');
    expect(activity.deal_id).toBeNull();
    expect(activity.company_id).toBeNull();
  });

  it('carries the invoice links when the message went out from an invoice', () => {
    const activity = buildWhatsAppActivity(
      {
        ...TARGET,
        kind: 'invoice',
        recordName: 'INV-2026-0001',
        leadId: null,
        dealId: 'deal-1',
        companyId: 'company-1',
      },
      'Hello',
      NOW
    );

    expect(activity.subject).toContain('INV-2026-0001');
    expect(activity.deal_id).toBe('deal-1');
    expect(activity.company_id).toBe('company-1');
    expect(activity.lead_id).toBeNull();
  });

  it('trims the message and stores no description when there is nothing to store', () => {
    expect(buildWhatsAppActivity(TARGET, '  Hello  ', NOW).description).toBe('Hello');
    expect(buildWhatsAppActivity(TARGET, '   ', NOW).description).toBeNull();
  });

  it('keeps the subject inside the column limit', () => {
    const activity = buildWhatsAppActivity(
      { ...TARGET, recordName: 'x'.repeat(400) },
      'Hello',
      NOW
    );
    expect(activity.subject.length).toBe(200);
  });
});
