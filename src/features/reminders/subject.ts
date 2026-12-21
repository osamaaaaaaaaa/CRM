import { t } from '../../i18n';
import { fillTemplate } from '../../lib/template';

/** The Arabic subject a reminder gets when it is created from a record. */
export function defaultReminderSubject(kind: 'lead' | 'deal', name: string): string {
  const template =
    kind === 'lead' ? t.reminders.defaultLeadSubject : t.reminders.defaultDealSubject;
  return fillTemplate(template, { name });
}
