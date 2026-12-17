import { supabase } from '../../lib/supabase';
import type { ProviderId } from './types';

/**
 * The one write a customer makes on this screen: ask for a service to be switched on.
 *
 * The row lands in `public.integration_requests` (see the 20261218140000 migration), which the
 * tenant can insert into and cannot read: the ask is not a record the customer browses. The
 * platform side reads the queue.
 *
 * The table is newer than the generated `src/types/database.ts`, which is regenerated with
 * `npm run db:types` and is not hand-edited here, so the call goes through without the typed
 * table. The cast is the reason: it disappears the moment the types are regenerated.
 */
export async function requestActivation(provider: ProviderId, note: string | null): Promise<void> {
  const client = supabase as unknown as {
    from(table: string): { insert(row: Record<string, unknown>): Promise<{ error: unknown }> };
  };
  const { error } = await client.from('integration_requests').insert({
    provider,
    note: note && note.trim() ? note.trim() : null,
  });
  if (error) throw error;
}
