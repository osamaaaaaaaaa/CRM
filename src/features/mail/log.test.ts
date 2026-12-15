import { describe, expect, it } from 'vitest';
import { ar } from '../../i18n/ar';
import { cleanAddress, isUsableEmail } from './address';
import { buildEmailActivity, buildMailClientActivity, buildMailtoUrl } from './log';
import type { MailTarget } from './types';

const TARGET: MailTarget = {
  recordName: 'شركة النور',
  address: 'customer@example.com',
  addressEditable: false,
  returnPath: '/leads/lead-1',
  leadId: 'lead-1',
  dealId: null,
  contactId: null,
  companyId: null,
};

const NOW = new Date('2026-12-15T19:00:00.000Z');

describe('buildEmailActivity', () => {
  it('logs a sent email as a completed activity on the record', () => {
    const activity = buildEmailActivity(
      TARGET,
      { to: 'customer@example.com', subject: 'عرض السعر', body: 'أهلاً بيك' },
      NOW
    );
    expect(activity.kind).toBe('email');
    expect(activity.subject).toBe('عرض السعر');
    expect(activity.completed_at).toBe(NOW.toISOString());
    expect(activity.due_at).toBeNull();
    expect(activity.lead_id).toBe('lead-1');
    expect(activity.description).toContain('customer@example.com');
    expect(activity.description).toContain('أهلاً بيك');
  });

  it('falls back to a whole Arabic sentence when the subject is empty', () => {
    const activity = buildEmailActivity(TARGET, { to: 'c@e.com', subject: '  ', body: 'x' }, NOW);
    expect(activity.subject).toBe('بريد — شركة النور');
  });

  it('keeps the subject inside the 200 character column', () => {
    const activity = buildEmailActivity(
      TARGET,
      { to: 'c@e.com', subject: 'x'.repeat(400), body: 'y' },
      NOW
    );
    expect(activity.subject?.length).toBe(200);
  });

  it('names the record on a mail-client send, because the subject is not proof', () => {
    const activity = buildMailClientActivity(
      TARGET,
      { to: 'c@e.com', subject: 'عرض', body: 'x' },
      NOW
    );
    expect(activity.subject).toBe(
      ar.mail.clientActivitySubject.replace('{name}', 'شركة النور').replace('{subject}', 'عرض')
    );
  });
});

describe('buildMailtoUrl', () => {
  it('percent-encodes the Arabic body into the query', () => {
    const url = buildMailtoUrl({ to: 'c@e.com', subject: 'عرض', body: 'سطر أول\nسطر تاني' });
    expect(url.startsWith('mailto:c@e.com?')).toBe(true);
    const params = new URLSearchParams(url.slice(url.indexOf('?') + 1));
    expect(params.get('subject')).toBe('عرض');
    expect(params.get('body')).toBe('سطر أول\nسطر تاني');
  });

  it('omits an empty subject and body', () => {
    expect(buildMailtoUrl({ to: 'c@e.com', subject: ' ', body: '' })).toBe('mailto:c@e.com');
  });
});

describe('address helpers', () => {
  it('accepts a usable address and lowercases it', () => {
    expect(isUsableEmail('a@b.com')).toBe(true);
    expect(cleanAddress(' A@B.com ')).toBe('a@b.com');
  });

  it('refuses a fragment or an empty value', () => {
    expect(isUsableEmail('')).toBe(false);
    expect(isUsableEmail('a@b')).toBe(false);
    expect(cleanAddress(null)).toBeNull();
  });
});
