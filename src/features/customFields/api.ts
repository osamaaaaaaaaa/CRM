import { supabase } from '../../lib/supabase';
import type {
  CustomField,
  CustomFieldEntity,
  CustomFieldInsert,
  CustomFieldUpdate,
  CustomFieldValue,
  CustomFieldValueMap,
} from './types';

const VALUE_PAGE_SIZE = 2000;

export async function listCustomFields(): Promise<CustomField[]> {
  const { data, error } = await supabase
    .from('custom_fields')
    .select('*')
    .order('entity', { ascending: true })
    .order('position', { ascending: true })
    .order('label', { ascending: true });

  if (error) throw error;
  return data;
}

export async function createCustomField(input: CustomFieldInsert): Promise<CustomField> {
  const { data, error } = await supabase.from('custom_fields').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function updateCustomField(
  id: string,
  patch: CustomFieldUpdate
): Promise<CustomField> {
  const { data, error } = await supabase
    .from('custom_fields')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function deleteCustomField(id: string): Promise<void> {
  const { error } = await supabase.from('custom_fields').delete().eq('id', id);
  if (error) throw error;
}

/**
 * Writes the whole order in one go: position 10, 20, 30, ... A move up or down is a swap
 * in the caller's array, and the row values are what the database keeps.
 */
export async function saveFieldOrder(fields: CustomField[]): Promise<void> {
  const results = await Promise.all(
    fields.map((field, index) =>
      supabase
        .from('custom_fields')
        .update({ position: (index + 1) * 10 })
        .eq('id', field.id)
    )
  );

  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
}

export async function listCustomFieldValues(
  entity: CustomFieldEntity,
  recordIds?: string[]
): Promise<CustomFieldValue[]> {
  let query = supabase
    .from('custom_field_values')
    .select('*')
    .eq('entity', entity)
    .limit(VALUE_PAGE_SIZE);

  if (recordIds) {
    if (recordIds.length === 0) return [];
    query = query.in('record_id', recordIds);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function setCustomFieldValues(
  entity: CustomFieldEntity,
  recordId: string,
  values: CustomFieldValueMap
): Promise<number> {
  const { data, error } = await supabase.rpc('set_custom_field_values', {
    p_entity: entity,
    p_record_id: recordId,
    p_values: values,
  });

  if (error) throw error;
  return data ?? 0;
}

export interface CustomValueBatchItem {
  recordId: string;
  values: CustomFieldValueMap;
}

/** One call for a page of imported rows; the per-record function does the validation. */
export async function setCustomFieldValuesBulk(
  entity: CustomFieldEntity,
  items: CustomValueBatchItem[]
): Promise<number> {
  const { data, error } = await supabase.rpc('set_custom_field_values_bulk', {
    p_entity: entity,
    p_items: items.map((item) => ({ record_id: item.recordId, values: item.values })),
  });

  if (error) throw error;
  return data ?? 0;
}

/** Called when a record is deleted, because the values have no foreign key to it. */
export async function deleteCustomFieldValues(
  entity: CustomFieldEntity,
  recordId: string
): Promise<void> {
  const { error } = await supabase
    .from('custom_field_values')
    .delete()
    .eq('entity', entity)
    .eq('record_id', recordId);

  if (error) throw error;
}
