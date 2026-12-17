import { supabase } from './supabase';

/**
 * Calls a database function the generated types do not know about yet.
 *
 * `src/types/database.ts` is generated from the live schema, and the aggregate functions the
 * lists and reports call are added by migrations the owner applies themselves. Until that file
 * is regenerated (`npm run db:types`) the function names are absent from it, so the one cast
 * lives here instead of at every call site. The result is typed by the caller, which is the
 * same trust the generated types carry.
 */
export async function callRpc<Result>(
  name: string,
  args: Record<string, unknown> = {}
): Promise<Result> {
  const { data, error } = await supabase.rpc(name as never, args as never);
  if (error) throw error;
  return data as Result;
}

/** True when the database has not had a function's migration applied yet. */
export function isMissingFunctionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  return code === 'PGRST202';
}
