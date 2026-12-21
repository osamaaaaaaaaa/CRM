import { formatCairoDate } from '../../lib/format';
import { numberLocale } from '../../lib/locale';
import type {
  CustomField,
  CustomFieldEntity,
  CustomFieldType,
  CustomFieldValue,
  CustomFieldValueMap,
  CustomValueError,
  CustomValueErrors,
} from './types';

const NUMBER_PATTERN = /^-?[0-9]{1,14}(\.[0-9]{1,4})?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TEXT_MAX_LENGTH = 500;

const numberFormatter = new Intl.NumberFormat(numberLocale(), {
  maximumFractionDigits: 4,
});

export function isCustomFieldEntity(value: string): value is CustomFieldEntity {
  return value === 'lead' || value === 'deal' || value === 'company';
}

export function isCustomFieldType(value: string): value is CustomFieldType {
  return value === 'text' || value === 'number' || value === 'date' || value === 'select';
}

/** A date-only string that is a real calendar day, not just the right shape. */
export function isDateOnly(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isEmptyCustomValue(value: string | null | undefined): boolean {
  return !value || value.trim() === '';
}

/** The single rule the form, the importer and the database agree on. */
export function customValueError(
  field: CustomField,
  raw: string | null | undefined
): CustomValueError | null {
  const value = (raw ?? '').trim();

  if (value === '') {
    return field.is_required ? 'required' : null;
  }

  if (field.field_type === 'number') {
    return NUMBER_PATTERN.test(value) ? null : 'number';
  }

  if (field.field_type === 'date') {
    return isDateOnly(value) ? null : 'date';
  }

  if (field.field_type === 'select') {
    return field.options.includes(value) ? null : 'choice';
  }

  return value.length > TEXT_MAX_LENGTH ? 'length' : null;
}

export function validateCustomValues(
  fields: CustomField[],
  values: CustomFieldValueMap
): CustomValueErrors {
  const errors: CustomValueErrors = {};

  for (const field of fields) {
    const error = customValueError(field, values[field.id]);
    if (error) errors[field.id] = error;
  }

  return errors;
}

export function emptyCustomValues(fields: CustomField[]): CustomFieldValueMap {
  const values: CustomFieldValueMap = {};
  for (const field of fields) values[field.id] = '';
  return values;
}

/** Turns the stored rows of one record into the text map the form edits. */
export function customValuesForRecord(
  fields: CustomField[],
  rows: CustomFieldValue[],
  recordId: string
): CustomFieldValueMap {
  const values = emptyCustomValues(fields);
  const byField = new Map(
    rows.filter((row) => row.record_id === recordId).map((row) => [row.field_id, row])
  );

  for (const field of fields) {
    const row = byField.get(field.id);
    if (!row) continue;

    if (field.field_type === 'number') {
      values[field.id] = row.value_number === null ? '' : String(row.value_number);
    } else if (field.field_type === 'date') {
      values[field.id] = row.value_date ?? '';
    } else {
      values[field.id] = row.value_text ?? '';
    }
  }

  return values;
}

/** The value as the record page shows it, or an empty string when there is none. */
export function formatCustomValue(field: CustomField, raw: string | null | undefined): string {
  const value = (raw ?? '').trim();
  if (value === '') return '';

  if (field.field_type === 'number') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? numberFormatter.format(parsed) : value;
  }

  if (field.field_type === 'date') {
    return isDateOnly(value) ? formatCairoDate(`${value}T00:00:00+02:00`) : value;
  }

  return value;
}

/** Fields of one entity in their configured order. */
export function fieldsForEntity(fields: CustomField[], entity: CustomFieldEntity): CustomField[] {
  return fields
    .filter((field) => field.entity === entity)
    .slice()
    .sort((a, b) => a.position - b.position || a.label.localeCompare(b.label, 'ar'));
}

/** The next position that puts a new field at the end of its entity's list. */
export function nextFieldPosition(fields: CustomField[], entity: CustomFieldEntity): number {
  const positions = fields
    .filter((field) => field.entity === entity)
    .map((field) => field.position);
  return positions.length === 0 ? 10 : Math.max(...positions) + 10;
}
