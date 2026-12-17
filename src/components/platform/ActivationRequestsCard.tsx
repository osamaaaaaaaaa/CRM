import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ar } from '../../i18n/ar';
import { formatCairoDateTime } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { INTEGRATIONS } from '../../features/integrations/catalog';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/useToast';

interface Row {
  id: string;
  provider: string;
  note: string | null;
  created_at: string;
  tenants: { name: string } | null;
}

/**
 * The queue behind «اطلب التفعيل».
 *
 * A customer asks from the integrations screen; this is where the ask arrives. It is a list and
 * one button: which company, which service, what they wrote, when, and «تم». The platform admin
 * reads every row and closes it; nothing here edits a customer's data.
 *
 * The table is newer than the generated `src/types/database.ts`, so the calls go through a small
 * untyped view of the same client, the same way the customer side writes the request.
 */
const client = supabase as unknown as {
  from(table: string): {
    select(columns: string): {
      eq(
        column: string,
        value: string
      ): {
        order(
          column: string,
          options: { ascending: boolean }
        ): Promise<{
          data: Row[] | null;
          error: unknown;
        }>;
      };
    };
    update(row: Record<string, unknown>): {
      eq(column: string, value: string): Promise<{ error: unknown }>;
    };
  };
};

function providerName(provider: string): string {
  return INTEGRATIONS.find((def) => def.id === provider)?.name ?? provider;
}

const REQUESTS_KEY = ['integration_requests', 'open'] as const;

export function ActivationRequestsCard() {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  // The queue is server state, so it is read with a query like every other screen: no
  // fetch-in-effect, and closing a row refreshes the list instead of patching it by hand.
  const requestsQuery = useQuery({
    queryKey: REQUESTS_KEY,
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await client
        .from('integration_requests')
        .select('id, provider, note, created_at, tenants(name)')
        .eq('status', 'open')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const closeMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await client
        .from('integration_requests')
        .update({ status: 'done' })
        .eq('id', id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      notify(ar.platform.requests.done);
      void queryClient.invalidateQueries({ queryKey: REQUESTS_KEY });
    },
    onError: () => notify(ar.platform.requests.failed),
  });

  const rows = requestsQuery.data ?? [];

  async function close(id: string) {
    setBusy(id);
    try {
      await closeMutation.mutateAsync(id);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="crm-card animate-card-rise rounded-xl p-4 space-y-3">
      <div className="space-y-0.5">
        <h3 className="text-sm font-bold text-slate-900">{ar.platform.requests.title}</h3>
        <p className="text-[11px] text-slate-500">{ar.platform.requests.subtitle}</p>
      </div>

      {requestsQuery.isLoading ? (
        <p className="text-xs text-slate-400">{ar.platform.requests.loading}</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-slate-400">{ar.platform.requests.empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">
                  {row.tenants?.name ?? '—'} — {providerName(row.provider)}
                </p>
                {row.note ? (
                  <p className="break-words text-[11px] text-slate-500">{row.note}</p>
                ) : null}
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {formatCairoDateTime(row.created_at)}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy === row.id}
                onClick={() => void close(row.id)}
              >
                {ar.platform.requests.close}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
