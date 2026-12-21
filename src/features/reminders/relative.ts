import { minutesUntil } from './schedule';
import { numberLocale } from '../../lib/locale';

const relativeFormatter = new Intl.RelativeTimeFormat(numberLocale(), { numeric: 'auto' });

/**
 * "قبل 5 دقائق" / "خلال ساعتين" for a due time. Like `formatCairoDateTime`,
 * the wording comes from `Intl`, not from a string glued together in a
 * component, so it stays a whole phrase in one language.
 */
export function relativeDueLabel(dueAt: string | null | undefined, now: Date): string {
  const minutes = minutesUntil(dueAt, now);
  if (minutes === null) return '';
  const rounded = Math.round(minutes);
  if (Math.abs(rounded) < 60) return relativeFormatter.format(rounded, 'minute');
  const hours = Math.round(rounded / 60);
  if (Math.abs(hours) < 24) return relativeFormatter.format(hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return relativeFormatter.format(days, 'day');
  return relativeFormatter.format(Math.round(days / 30), 'month');
}
