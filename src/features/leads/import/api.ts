import { mapErrorToArabic } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import { setCustomFieldValues, setCustomFieldValuesBulk } from '../../customFields/api';
import type { CustomField } from '../../customFields/types';
import type { LeadInsert } from '../types';
import type { ExistingLeadKey, ImportFailure, MappedLeadRow } from './types';

export const IMPORT_BATCH_SIZE = 100;
const KEY_PAGE_SIZE = 1000;
const KEY_PAGE_LIMIT = 20;

/**
 * Every lead in the caller's tenant, reduced to the keys dedupe needs. RLS
 * scopes the select to the active tenant, so nothing else can leak in.
 */
export async function listExistingLeadKeys(): Promise<ExistingLeadKey[]> {
  const all: ExistingLeadKey[] = [];

  for (let page = 0; page < KEY_PAGE_LIMIT; page += 1) {
    const from = page * KEY_PAGE_SIZE;
    const { data, error } = await supabase
      .from('leads')
      .select('id,name,phone,email')
      .order('created_at', { ascending: false })
      .range(from, from + KEY_PAGE_SIZE - 1);

    if (error) throw error;
    all.push(...data);
    if (data.length < KEY_PAGE_SIZE) break;
  }

  return all;
}

function toLeadInsert(row: MappedLeadRow): LeadInsert {
  return {
    name: row.name,
    phone: row.phone,
    email: row.email,
    company_name: row.companyName,
    whatsapp: row.whatsapp,
    source: row.source,
    campaign_name: row.campaignName,
    heat: row.heat,
    purpose: row.purpose,
    interested_developer: row.interestedDeveloper,
    city: row.city,
    notes: row.notes,
    amount_minor: row.amountMinor,
  };
}

function isFatalError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: string; status?: number };
  return candidate.code === '42501' || candidate.code === '28000' || candidate.status === 403;
}

interface InsertedLeadKey {
  id: string;
  phone: string | null;
  email: string | null;
}

async function insertBatch(payload: LeadInsert[]): Promise<InsertedLeadKey[]> {
  const { data, error } = await supabase
    .from('leads')
    .insert(payload as never)
    .select('id,phone,email');
  if (error) throw error;
  return data;
}

/**
 * The custom values of one batch. The phone, then the email, is what ties an inserted row
 * back to the file row it came from: the importer already refused a file with a repeated
 * phone or email, and a row with neither is not importable, so the key is unique.
 */
async function writeCustomValues(
  rows: MappedLeadRow[],
  inserted: InsertedLeadKey[],
  onWarning: (lineNumber: number, reason: string) => void
): Promise<void> {
  const idByKey = new Map<string, string>();
  for (const lead of inserted) {
    if (lead.phone) idByKey.set(lead.phone, lead.id);
    if (lead.email) idByKey.set(lead.email, lead.id);
  }

  const items: Array<{ recordId: string; values: Record<string, string>; lineNumber: number }> = [];

  for (const row of rows) {
    if (Object.keys(row.customValues).length === 0) continue;
    const id = idByKey.get(row.phone ?? '') ?? idByKey.get(row.email ?? '');
    if (!id) {
      onWarning(row.lineNumber, mapErrorToArabic(new Error('lead_not_found')));
      continue;
    }
    items.push({ recordId: id, values: row.customValues, lineNumber: row.lineNumber });
  }

  if (items.length === 0) return;

  try {
    await setCustomFieldValuesBulk(
      'lead',
      items.map((item) => ({ recordId: item.recordId, values: item.values }))
    );
    return;
  } catch {
    // One bad row must not lose the other rows' values: retry them one at a time so the
    // failing row is the only one reported.
    for (const item of items) {
      try {
        await setCustomFieldValues('lead', item.recordId, item.values);
      } catch (rowError) {
        onWarning(item.lineNumber, mapErrorToArabic(rowError));
      }
    }
  }
}

async function insertOne(payload: LeadInsert): Promise<string> {
  const { data, error } = await supabase
    .from('leads')
    .insert(payload as never)
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

export interface ImportRunResult {
  imported: number;
  failed: ImportFailure[];
  warnings: ImportFailure[];
}

/**
 * Inserts rows in batches of 100 as the signed-in user. tenant_id and created_by
 * are never sent: the table defaults take them from the JWT and the insert
 * policy checks them. When a batch fails, the rows are retried one by one so a
 * single bad row is reported instead of losing the other 99.
 */
export async function runImport(
  rows: MappedLeadRow[],
  customFields: CustomField[] = [],
  onProgress?: (done: number, total: number) => void
): Promise<ImportRunResult> {
  let imported = 0;
  const failed: ImportFailure[] = [];
  const warnings: ImportFailure[] = [];
  const hasCustomFields = customFields.length > 0;

  const addWarning = (lineNumber: number, reason: string) => {
    warnings.push({ lineNumber, reason });
  };

  for (let start = 0; start < rows.length; start += IMPORT_BATCH_SIZE) {
    const batch = rows.slice(start, start + IMPORT_BATCH_SIZE);
    const payloads = batch.map(toLeadInsert);

    try {
      const inserted = await insertBatch(payloads);
      imported += batch.length;
      if (hasCustomFields) await writeCustomValues(batch, inserted, addWarning);
    } catch (error) {
      if (isFatalError(error)) throw error;

      for (let index = 0; index < batch.length; index += 1) {
        const row = batch[index];
        const payload = payloads[index];
        if (!row || !payload) continue;

        try {
          const insertedId = await insertOne(payload);
          imported += 1;
          if (hasCustomFields && Object.keys(row.customValues).length > 0) {
            try {
              await setCustomFieldValues('lead', insertedId, row.customValues);
            } catch (customError) {
              addWarning(row.lineNumber, mapErrorToArabic(customError));
            }
          }
        } catch (rowError) {
          failed.push({ lineNumber: row.lineNumber, reason: mapErrorToArabic(rowError) });
        }
      }
    }

    onProgress?.(Math.min(start + batch.length, rows.length), rows.length);
  }

  return { imported, failed, warnings };
}
