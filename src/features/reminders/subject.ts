import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';

/** The Arabic subject a reminder gets when it is created from a record. */
export function defaultReminderSubject(kind: 'lead' | 'deal', name: string): string {
  const template =
    kind === 'lead' ? ar.reminders.defaultLeadSubject : ar.reminders.defaultDealSubject;
  return fillTemplate(template, { name });
}
