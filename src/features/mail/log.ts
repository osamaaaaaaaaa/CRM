import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import type { ActivityInsert } from '../activities/types';
import type { MailTarget } from './types';

/**
 * A sent email is an `activities` row with `kind = 'email'`, the message in
 * `description` and `completed_at` set, so it reads as something that happened
 * rather than a task still waiting. No new table and no schema change: the
 * table already carries the four record links and the kind.
 *
 * A message that goes out through Gmail is logged only after the Gmail API
 * returned a message id, so the row records a send that really happened. A
 * message opened in his own mail client is logged only when he says he sent it,
 * because the CRM cannot see his inbox.
 */

/** `activities.subject` is 1-200 characters and `description` is free text. */
const MAX_SUBJECT = 200;
const MAX_DESCRIPTION = 4000;

export interface LoggedMail {
  to: string;
  subject: string;
  body: string;
}

function links(target: MailTarget) {
  return {
    lead_id: target.leadId,
    deal_id: target.dealId,
    contact_id: target.contactId,
    company_id: target.companyId,
  };
}

export function buildEmailActivity(
  target: MailTarget,
  mail: LoggedMail,
  now: Date = new Date()
): ActivityInsert {
  const fallback = fillTemplate(ar.mail.activitySubject, { name: target.recordName });
  const subject = mail.subject.trim() || fallback;
  const description = fillTemplate(ar.mail.activityBody, {
    to: mail.to.trim(),
    body: mail.body.trim(),
  });

  return {
    kind: 'email',
    subject: subject.slice(0, MAX_SUBJECT),
    description: description === '' ? null : description.slice(0, MAX_DESCRIPTION),
    priority: 'medium',
    due_at: null,
    completed_at: now.toISOString(),
    ...links(target),
  };
}

export function buildMailClientActivity(
  target: MailTarget,
  mail: LoggedMail,
  now: Date = new Date()
): ActivityInsert {
  const subject = fillTemplate(ar.mail.clientActivitySubject, {
    name: target.recordName,
    subject: mail.subject.trim() || ar.mail.activityFallbackSubject,
  });
  const description = fillTemplate(ar.mail.activityBody, {
    to: mail.to.trim(),
    body: mail.body.trim(),
  });

  return {
    kind: 'email',
    subject: subject.slice(0, MAX_SUBJECT),
    description: description === '' ? null : description.slice(0, MAX_DESCRIPTION),
    priority: 'medium',
    due_at: null,
    completed_at: now.toISOString(),
    ...links(target),
  };
}

/** The `mailto:` the panel opens, with everything already filled in. */
export function buildMailtoUrl(mail: LoggedMail): string {
  const params = new URLSearchParams();
  if (mail.subject.trim() !== '') params.set('subject', mail.subject.trim());
  if (mail.body.trim() !== '') params.set('body', mail.body);
  const query = params.toString();
  return `mailto:${mail.to.trim()}${query === '' ? '' : `?${query}`}`;
}
