import { ar } from '../../i18n/ar';
import { isBillingInterval, isPaymentMethod, isPlanCode } from './types';

/** A plan code from the database, in Arabic. An unknown code is shown as it came. */
export function planName(code: string): string {
  return isPlanCode(code) ? ar.plans.names[code] : code;
}

export function planTagline(code: string): string {
  return isPlanCode(code) ? ar.plans.taglines[code] : '';
}

/** A status the database can return, in Arabic. `expired` is derived, not stored. */
export function statusLabel(status: string): string {
  const map: Record<string, string> = ar.subscription.statuses;
  return map[status] ?? status;
}

export function intervalLabel(interval: string): string {
  if (!isBillingInterval(interval)) return interval;
  return interval === 'year' ? ar.subscription.yearly : ar.subscription.monthly;
}

export function paymentMethodLabel(method: string | null): string {
  if (!method) return ar.platform.noRequest;
  if (!isPaymentMethod(method)) return method;
  return ar.platform.methods[method];
}
