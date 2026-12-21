import { useQuery } from '@tanstack/react-query';
import { useStagesQuery } from '../deals/queries';
import { cairoDateKey } from '../reminders/schedule';
import { loadOverdueInvoices, loadStalledDeals, loadTodayLeads } from './api';
import { loadMarketingToday } from './marketing';

export const todayKeys = {
  all: ['today'] as const,
  leads: (agentId: string | null, day: string) => ['today', 'leads', agentId, day] as const,
  deals: (agentId: string | null, day: string) => ['today', 'deals', agentId, day] as const,
  invoices: (day: string) => ['today', 'invoices', day] as const,
  marketing: (day: string) => ['today', 'marketing', day] as const,
};

/**
 * The day is part of every key, so a screen left open past midnight asks again for the new
 * day's work instead of showing yesterday's list under today's date.
 */
export function useTodayLeadsQuery(agentId: string | null, now: Date) {
  const day = cairoDateKey(now);
  return useQuery({
    queryKey: todayKeys.leads(agentId, day),
    queryFn: () => loadTodayLeads(agentId, now),
  });
}

export function useStalledDealsQuery(agentId: string | null, now: Date) {
  const day = cairoDateKey(now);
  const stagesQuery = useStagesQuery();
  const stages = stagesQuery.data ?? [];
  return useQuery({
    queryKey: todayKeys.deals(agentId, day),
    queryFn: () => loadStalledDeals(agentId, stages, now),
    // A deal's stage is what tells "open" from "closed", so the list waits for them.
    enabled: stagesQuery.isSuccess,
  });
}

export function useOverdueInvoicesQuery(now: Date) {
  const day = cairoDateKey(now);
  return useQuery({
    queryKey: todayKeys.invoices(day),
    queryFn: () => loadOverdueInvoices(now),
  });
}

/**
 * The entry side of the day, for the marketing desk. Keyed by the Cairo day like the rest of the
 * screen: a page left open past midnight asks for the new day's entries instead of showing
 * yesterday's count under today's date.
 */
export function useMarketingTodayQuery(now: Date) {
  const day = cairoDateKey(now);
  return useQuery({
    queryKey: todayKeys.marketing(day),
    queryFn: () => loadMarketingToday(now),
  });
}
