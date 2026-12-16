import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import {
  LANDING_PLANS,
  LANDING_TRIAL_DAYS,
  toLandingPlans,
  toTrialDays,
  type LandingPlan,
  type PublicPlanRow,
} from './plans';

async function fetchPublicPlans(): Promise<PublicPlanRow[]> {
  const { data, error } = await supabase.rpc('public_plans');
  if (error) throw error;
  return (data ?? []) as PublicPlanRow[];
}

export interface LandingPlans {
  plans: readonly LandingPlan[];
  trialDays: number;
  /** True once the prices on screen came from the database, not from the mirror. */
  isLive: boolean;
}

/**
 * The prices on the marketing page, from the live plan rows.
 *
 * A signed-out visitor cannot read `public.plans` (it is authenticated-only), so the page
 * asks the security definer function instead. If that read fails — the project has not had
 * the dashboard migration applied, or the network is down — the page shows the mirror in
 * `plans.ts` and nothing on it breaks.
 */
export function useLandingPlans(): LandingPlans {
  const query = useQuery({
    queryKey: ['landing_plans'],
    queryFn: fetchPublicPlans,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  if (query.isSuccess && query.data) {
    return {
      plans: toLandingPlans(query.data),
      trialDays: toTrialDays(query.data),
      isLive: query.data.length > 0,
    };
  }

  return { plans: LANDING_PLANS, trialDays: LANDING_TRIAL_DAYS, isLive: false };
}
