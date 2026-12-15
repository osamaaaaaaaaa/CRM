import type { Database } from '../../types/database';

export type CustomFieldEntity = 'lead' | 'deal' | 'company';
export type CustomFieldType = 'text' | 'number' | 'date' | 'select';

export type CustomField = Database['public']['Tables']['custom_fields']['Row'];
export type CustomFieldInsert = Database['public']['Tables']['custom_fields']['Insert'];
export type CustomFieldUpdate = Database['public']['Tables']['custom_fields']['Update'];
export type CustomFieldValue = Database['public']['Tables']['custom_field_values']['Row'];

export const CUSTOM_FIELD_ENTITIES: readonly CustomFieldEntity[] = ['lead', 'deal', 'company'];
export const CUSTOM_FIELD_TYPES: readonly CustomFieldType[] = ['text', 'number', 'date', 'select'];

/** Field id to the value as text. An empty string means "no value". */
export type CustomFieldValueMap = Record<string, string>;

export type CustomValueError = 'required' | 'number' | 'date' | 'choice' | 'length';

export type CustomValueErrors = Partial<Record<string, CustomValueError>>;
