import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import type { ActivityInsert } from '../activities/types';
import type { WhatsAppTarget } from './types';

/**
 * A sent WhatsApp message is an `activities` row with `kind = 'whatsapp'`, the
 * message itself in `description` and `completed_at` set, so it reads as
 * something that happened rather than a task still waiting. No new table and
 * no schema change: the table already carries the four record links and the
 * kind, and the existing insert policy accepts it.
 */

/** `activities.subject` is 1-200 characters and `description` is free text. */
const MAX_SUBJECT = 200;
const MAX_DESCRIPTION = 4000;

export function buildWhatsAppActivity(
  target: WhatsAppTarget,
  message: string,
  now: Date = new Date()
): ActivityInsert {
  const subject = fillTemplate(ar.whatsapp.activitySubject, { name: target.recordName })
    .trim()
    .slice(0, MAX_SUBJECT);
  const description = message.trim().slice(0, MAX_DESCRIPTION);

  return {
    kind: 'whatsapp',
    subject: subject === '' ? ar.whatsapp.activityFallbackSubject : subject,
    description: description === '' ? null : description,
    priority: 'medium',
    due_at: null,
    completed_at: now.toISOString(),
    lead_id: target.leadId,
    deal_id: target.dealId,
    contact_id: target.contactId,
    company_id: target.companyId,
  };
}
