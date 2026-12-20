/**
 * إعدادات تقرير الأسبوع بالإيميل: what the owner sets once, and the schedule reads.
 *
 * The settings live in one row per workspace, so the schedule and the sending function read a
 * configuration instead of a constant: changing the day, the hour, the recipients or turning it
 * off takes effect on the next tick without a deploy.
 */
import { ar } from '../../i18n/ar';

export interface ReportSettings {
  /** The switch. Off means nothing is sent, and the report stays on the screen. */
  enabled: boolean;
  recipients: string[];
  /** 0 is Sunday, the first day of the Egyptian week. */
  weekday: number;
  hour: number;
  minute: number;
  /** Null until the first successful send. */
  lastSentAt: string | null;
  /** Whether a sending credential is stored for this workspace. The value itself never leaves the server. */
  hasCredential?: boolean;
  /** When the stored credential was last replaced, for «آخر تحديث». */
  credentialUpdatedAt?: string | null;
}

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  enabled: false,
  recipients: [],
  weekday: 0,
  hour: 8,
  minute: 0,
  lastSentAt: null,
  hasCredential: false,
  credentialUpdatedAt: null,
};

export const WEEKDAYS = [
  ar.reportEmail.weekdays.sunday,
  ar.reportEmail.weekdays.monday,
  ar.reportEmail.weekdays.tuesday,
  ar.reportEmail.weekdays.wednesday,
  ar.reportEmail.weekdays.thursday,
  ar.reportEmail.weekdays.friday,
  ar.reportEmail.weekdays.saturday,
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

/** `08:00` in the owner's words: «٨:٠٠ ص». */
export function timeLabel(hour: number, minute: number): string {
  const suffix = hour < 12 ? ar.reportEmail.am : ar.reportEmail.pm;
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, '0');
  return `${twelve}:${mm} ${suffix}`;
}

/** The sentence under the form: when the next report goes out, or that it is off. */
export function scheduleLine(settings: ReportSettings): string {
  if (!settings.enabled) return ar.reportEmail.scheduleOff;
  return ar.reportEmail.scheduleLine
    .replace('{day}', WEEKDAYS[settings.weekday] ?? '')
    .replace('{time}', timeLabel(settings.hour, settings.minute));
}

/** What stops a save, in his words; null when the form is good. */
export function settingsProblem(settings: ReportSettings): string | null {
  const recipients = settings.recipients.map((email) => email.trim()).filter(Boolean);
  if (recipients.length === 0 || recipients.some((email) => !isEmail(email))) {
    return ar.reportEmail.errorRecipients;
  }
  if (settings.weekday < 0 || settings.weekday > 6) return ar.reportEmail.errorSchedule;
  if (settings.hour < 0 || settings.hour > 23) return ar.reportEmail.errorSchedule;
  if (settings.minute < 0 || settings.minute > 59) return ar.reportEmail.errorSchedule;
  return null;
}
