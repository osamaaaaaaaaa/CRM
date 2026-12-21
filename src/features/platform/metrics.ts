import type { BarChartPoint } from '../../components/ui/BarChart';
import type { Plan, PlatformTenant } from '../subscription/types';
import { numberLocale } from '../../lib/locale';

/** The states a screen can filter on. `expired` is derived by the database, never stored. */
export const STATUS_KEYS = ['active', 'trialing', 'past_due', 'expired', 'canceled'] as const;
export type StatusKey = (typeof STATUS_KEYS)[number];

export type StatusFilter = 'all' | StatusKey;

export interface StatusCounts {
  total: number;
  active: number;
  trialing: number;
  past_due: number;
  expired: number;
  canceled: number;
}

export interface Renewal {
  tenant: PlatformTenant;
  endsAt: string;
}

export interface PlanCount {
  code: string;
  count: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function isStatusKey(value: string): value is StatusKey {
  return (STATUS_KEYS as readonly string[]).includes(value);
}

export function countByStatus(tenants: readonly PlatformTenant[]): StatusCounts {
  const counts: StatusCounts = {
    total: tenants.length,
    active: 0,
    trialing: 0,
    past_due: 0,
    expired: 0,
    canceled: 0,
  };
  for (const tenant of tenants) {
    const status = tenant.effective_status;
    if (isStatusKey(status)) counts[status] += 1;
  }
  return counts;
}

/**
 * Recurring revenue per month, in piastres. Only a subscription that is actually running
 * counts: a trial earns nothing yet, and an expired or canceled one has stopped paying.
 * A yearly plan is spread over the twelve months it buys, which is the number a monthly
 * figure is asking for.
 */
export function monthlyRecurringMinor(
  tenants: readonly PlatformTenant[],
  plans: readonly Plan[]
): number {
  const byCode = new Map(plans.map((plan) => [plan.code, plan]));
  let total = 0;
  for (const tenant of tenants) {
    if (tenant.effective_status !== 'active') continue;
    const plan = byCode.get(tenant.plan_code);
    if (!plan) continue;
    total +=
      tenant.billing_interval === 'year'
        ? Math.round(plan.price_year_minor / 12)
        : plan.price_month_minor;
  }
  return total;
}

const monthKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
});

const monthLabelFormat = new Intl.DateTimeFormat(numberLocale(), {
  timeZone: 'UTC',
  month: 'short',
});

/** `YYYY-MM` on Cairo wall clock, so a signup at 1 AM on the 1st lands in the right month. */
export function monthKey(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return monthKeyFormat.format(date);
}

/** New tenants per month, oldest first, because the chart reads right to left in Arabic. */
export function signupSeries(
  tenants: readonly PlatformTenant[],
  months = 6,
  now: Date = new Date()
): BarChartPoint[] {
  const [yearText, monthText] = monthKey(now).split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const points: BarChartPoint[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const bucket = new Date(Date.UTC(year, month - 1 - offset, 1));
    const key = monthKey(bucket);
    points.push({ key, label: monthLabelFormat.format(bucket), value: 0 });
  }
  const index = new Map(points.map((point) => [point.key, point]));
  for (const tenant of tenants) {
    const bucket = index.get(monthKey(tenant.created_at));
    if (bucket) bucket.value += 1;
  }
  return points;
}

/**
 * The end that matters for a tenant: the trial's clock while it is trialing, the paid
 * period's end once it is not. Null when the database holds neither.
 */
export function periodEnd(tenant: PlatformTenant): string | null {
  return tenant.effective_status === 'trialing' ? tenant.trial_ends_at : tenant.current_period_end;
}

/** Subscriptions and trials ending inside the window, soonest first. */
export function upcomingEnds(
  tenants: readonly PlatformTenant[],
  days = 30,
  now: number = Date.now()
): Renewal[] {
  const limit = now + days * DAY_MS;
  const renewals: Renewal[] = [];
  for (const tenant of tenants) {
    const endsAt = periodEnd(tenant);
    if (!endsAt) continue;
    const at = new Date(endsAt).getTime();
    if (!Number.isFinite(at) || at < now || at > limit) continue;
    renewals.push({ tenant, endsAt });
  }
  return renewals.sort((a, b) => new Date(a.endsAt).getTime() - new Date(b.endsAt).getTime());
}

/** Search over the two things an owner types: the company name and the slug in its links. */
export function filterTenants(
  tenants: readonly PlatformTenant[],
  query: string,
  status: StatusFilter
): PlatformTenant[] {
  const needle = query.trim().toLowerCase();
  return tenants.filter((tenant) => {
    if (status !== 'all' && tenant.effective_status !== status) return false;
    if (!needle) return true;
    return (
      tenant.name.toLowerCase().includes(needle) ||
      tenant.slug.toLowerCase().includes(needle) ||
      tenant.business_type.toLowerCase().includes(needle)
    );
  });
}

/** How many tenants sit on each plan, in the order the plans are sold. */
export function planMix(tenants: readonly PlatformTenant[], plans: readonly Plan[]): PlanCount[] {
  const counts = new Map<string, number>();
  for (const tenant of tenants) {
    counts.set(tenant.plan_code, (counts.get(tenant.plan_code) ?? 0) + 1);
  }
  const ordered: PlanCount[] = plans.map((plan) => ({
    code: plan.code,
    count: counts.get(plan.code) ?? 0,
  }));
  for (const [code, count] of counts) {
    if (!ordered.some((entry) => entry.code === code)) ordered.push({ code, count });
  }
  return ordered;
}
