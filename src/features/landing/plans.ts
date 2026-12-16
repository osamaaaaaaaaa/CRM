import type { PlanCode } from '../subscription/types';

/**
 * The landing page's fallback copy of the three plans.
 *
 * The page reads the live prices through `public_plans()` (a security definer function
 * granted to `anon`), so a price changed from the owner console shows up without a deploy.
 * This mirror is what the page shows when that read fails, and what the tests pin: the
 * numbers come from the seed in `supabase/migrations/20261216030000_plans_subscriptions_signup.sql`,
 * and `plans.test.ts` pins every one of them, so a drift shows up as a failing test rather
 * than a wrong price on the page.
 */
export interface LandingPlan {
  code: PlanCode;
  priceMonthMinor: number;
  priceYearMinor: number;
  maxUsers: number | null;
  maxLeads: number | null;
  moduleCount: number;
}

export const LANDING_PLANS: readonly LandingPlan[] = [
  {
    code: 'starter',
    priceMonthMinor: 75000,
    priceYearMinor: 750000,
    maxUsers: 2,
    maxLeads: 1000,
    moduleCount: 7,
  },
  {
    code: 'growth',
    priceMonthMinor: 150000,
    priceYearMinor: 1500000,
    maxUsers: 8,
    maxLeads: 10000,
    moduleCount: 15,
  },
  {
    code: 'pro',
    priceMonthMinor: 290000,
    priceYearMinor: 2900000,
    maxUsers: null,
    maxLeads: null,
    moduleCount: 15,
  },
];

/** Every plan starts on the same trial; the length lives on `plans.trial_days`. */
export const LANDING_TRIAL_DAYS = 14;

/** One row of `public_plans()`. */
export interface PublicPlanRow {
  code: string;
  price_month_minor: number;
  price_year_minor: number;
  max_users: number | null;
  max_leads: number | null;
  module_count: number;
  trial_days: number;
  sort_order: number;
}

const PLAN_CODES: readonly string[] = ['starter', 'growth', 'pro'];

/**
 * The live rows as the page renders them. Anything the database sends that the page cannot
 * read as a plan (an unknown code, a price that is not a number, an empty answer) is dropped;
 * an answer with no usable plan at all falls back to the mirror rather than showing a page
 * with no prices.
 */
export function toLandingPlans(rows: readonly PublicPlanRow[] | null | undefined): LandingPlan[] {
  if (!rows || rows.length === 0) return [...LANDING_PLANS];

  const usable = rows
    .filter(
      (row) =>
        PLAN_CODES.includes(row.code) &&
        Number.isFinite(row.price_month_minor) &&
        Number.isFinite(row.price_year_minor)
    )
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map<LandingPlan>((row) => ({
      code: row.code as PlanCode,
      priceMonthMinor: Number(row.price_month_minor),
      priceYearMinor: Number(row.price_year_minor),
      maxUsers: row.max_users ?? null,
      maxLeads: row.max_leads ?? null,
      moduleCount: Number(row.module_count ?? 0),
    }));

  return usable.length > 0 ? usable : [...LANDING_PLANS];
}

/** The trial length the database sells, or the mirror's when it did not answer. */
export function toTrialDays(rows: readonly PublicPlanRow[] | null | undefined): number {
  const value = rows?.find((row) => Number.isFinite(row.trial_days))?.trial_days;
  return typeof value === 'number' ? value : LANDING_TRIAL_DAYS;
}
