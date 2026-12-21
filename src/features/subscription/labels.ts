import { t } from '../../i18n';
import { isBillingInterval, isPaymentMethod, isPlanCode } from './types';

/** A plan code from the database, in Arabic. An unknown code is shown as it came. */
export function planName(code: string): string {
  return isPlanCode(code) ? t.plans.names[code] : code;
}

export function planTagline(code: string): string {
  return isPlanCode(code) ? t.plans.taglines[code] : '';
}

/** A status the database can return, in Arabic. `expired` is derived, not stored. */
export function statusLabel(status: string): string {
  const map: Record<string, string> = t.subscription.statuses;
  return map[status] ?? status;
}

export function intervalLabel(interval: string): string {
  if (!isBillingInterval(interval)) return interval;
  return interval === 'year' ? t.subscription.yearly : t.subscription.monthly;
}

export function paymentMethodLabel(method: string | null): string {
  if (!method) return t.platform.noRequest;
  if (!isPaymentMethod(method)) return method;
  return t.platform.methods[method];
}
