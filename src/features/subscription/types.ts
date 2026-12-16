import type { Database } from '../../types/database';

export type Plan = Database['public']['Tables']['plans']['Row'];
export type SubscriptionRow = Database['public']['Tables']['subscriptions']['Row'];
export type SubscriptionRequestRow = Database['public']['Tables']['subscription_requests']['Row'];
export type MySubscription = Database['public']['Functions']['my_subscription']['Returns'][number];
export type PlatformTenant =
  Database['public']['Functions']['platform_list_tenants']['Returns'][number];

/** Mirrors the check on `public.plans.code`. */
export const PLAN_CODES = ['starter', 'growth', 'pro'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/** Mirrors `public.subscriptions.billing_interval`. */
export const BILLING_INTERVALS = ['month', 'year'] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

/**
 * The four stored states plus `expired`, which the database derives from the clock. A screen
 * never writes `expired`; it only reads it.
 */
export type EffectiveStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired';

export type StatusTone = 'emerald' | 'blue' | 'amber' | 'rose' | 'slate';

/** How a platform activation is paid for, recorded so the row explains itself later. */
export const PAYMENT_METHODS = ['bank_transfer', 'cash', 'wallet', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function isPlanCode(value: string | null | undefined): value is PlanCode {
  return typeof value === 'string' && (PLAN_CODES as readonly string[]).includes(value);
}

export function isBillingInterval(value: string | null | undefined): value is BillingInterval {
  return typeof value === 'string' && (BILLING_INTERVALS as readonly string[]).includes(value);
}

export function isPaymentMethod(value: string | null | undefined): value is PaymentMethod {
  return typeof value === 'string' && (PAYMENT_METHODS as readonly string[]).includes(value);
}

/**
 * Read-only means the database refuses writes for this tenant: the trial or paid period ran
 * out, or the subscription was canceled. `past_due` still writes, because it is inside the
 * grace week the activation screen grants.
 */
export function isReadOnly(status: string | null | undefined): boolean {
  return status === 'expired' || status === 'canceled';
}

/** A trial with a week or less left is worth a banner; an expired one always is. */
export function isTrialEndingSoon(
  status: string | null | undefined,
  daysLeft: number | null | undefined
): boolean {
  return status === 'trialing' && typeof daysLeft === 'number' && daysLeft <= 7;
}

/**
 * Used against a limit, as a whole percent, capped at 100. A plan without the limit has no
 * percentage to show, which the caller renders as "بلا حد" rather than an empty bar.
 */
export function usagePercent(used: number, limit: number | null | undefined): number | null {
  if (limit === null || limit === undefined || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}

/** The price a plan charges for one billing interval, in piastres. */
export function planPriceMinor(
  plan: Pick<Plan, 'price_month_minor' | 'price_year_minor'>,
  interval: BillingInterval
): number {
  return interval === 'year' ? plan.price_year_minor : plan.price_month_minor;
}

export function statusTone(status: string | null | undefined): StatusTone {
  switch (status) {
    case 'active':
      return 'emerald';
    case 'trialing':
      return 'blue';
    case 'past_due':
      return 'amber';
    case 'expired':
    case 'canceled':
      return 'rose';
    default:
      return 'slate';
  }
}
