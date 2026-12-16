import { supabase } from '../../lib/supabase';

/**
 * The units a hold or a visit can point at. The units slice owns the table; until its migration
 * lands the read fails with "relation does not exist" (42P01) or PostgREST's missing-table code,
 * and the pickers simply show no units instead of breaking the screen.
 */
const UNIT_TYPE_LABELS: Record<string, string> = {
  residential: 'سكني',
  commercial: 'تجاري',
  administrative: 'إداري',
};

export interface UnitOption {
  id: string;
  label: string;
  status: string | null;
  project_id: string | null;
}

export function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    (err.message ?? '').includes('does not exist') ||
    (err.message ?? '').includes('Could not find the table')
  );
}

export async function listUnitOptions(): Promise<UnitOption[]> {
  const { data, error } = await supabase
    .from('units' as never)
    .select('*')
    .limit(500);

  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }

  const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
  return rows.map((row) => {
    const code = typeof row.code === 'string' ? row.code : '';
    const kind = typeof row.unit_type === 'string' ? row.unit_type : '';
    const label =
      [code, UNIT_TYPE_LABELS[kind] ?? kind].filter(Boolean).join(' — ') || String(row.id);
    return {
      id: String(row.id),
      label,
      status: typeof row.status === 'string' ? row.status : null,
      project_id: typeof row.project_id === 'string' ? row.project_id : null,
    };
  });
}
