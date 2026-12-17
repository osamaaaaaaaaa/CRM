import { describe, expect, it } from 'vitest';
import {
  customValueError,
  customValuesForRecord,
  emptyCustomValues,
  fieldsForEntity,
  formatCustomValue,
  isDateOnly,
  nextFieldPosition,
  validateCustomValues,
} from './validate';
import type { CustomField, CustomFieldValue } from './types';

function field(overrides: Partial<CustomField>): CustomField {
  return {
    id: 'f1',
    tenant_id: 't1',
    entity: 'lead',
    label: 'حقل',
    field_type: 'text',
    options: [],
    is_required: false,
    show_in_list: false,
    position: 10,
    created_by: 'u1',
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
    ...overrides,
  };
}

function value(overrides: Partial<CustomFieldValue>): CustomFieldValue {
  return {
    id: 'v1',
    tenant_id: 't1',
    field_id: 'f1',
    entity: 'lead',
    record_id: 'r1',
    value_text: null,
    value_number: null,
    value_date: null,
    created_by: 'u1',
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
    ...overrides,
  };
}

describe('customValueError', () => {
  it('accepts an empty optional field', () => {
    expect(customValueError(field({}), '')).toBeNull();
  });

  it('refuses an empty required field', () => {
    expect(customValueError(field({ is_required: true }), '   ')).toBe('required');
  });

  it('accepts a decimal number and refuses text', () => {
    expect(customValueError(field({ field_type: 'number' }), '12.5')).toBeNull();
    expect(customValueError(field({ field_type: 'number' }), '12,5')).toBe('number');
    expect(customValueError(field({ field_type: 'number' }), 'كتير')).toBe('number');
  });

  it('refuses a number with more than four decimals', () => {
    expect(customValueError(field({ field_type: 'number' }), '1.23456')).toBe('number');
  });

  it('accepts a real date and refuses an impossible one', () => {
    expect(customValueError(field({ field_type: 'date' }), '2026-02-28')).toBeNull();
    expect(customValueError(field({ field_type: 'date' }), '2026-02-30')).toBe('date');
    expect(customValueError(field({ field_type: 'date' }), '15/12/2026')).toBe('date');
  });

  it('refuses a choice that is not one of the options', () => {
    const select = field({ field_type: 'select', options: ['عميل', 'مورد'] });
    expect(customValueError(select, 'عميل')).toBeNull();
    expect(customValueError(select, 'شريك')).toBe('choice');
  });

  it('refuses text longer than the column allows', () => {
    expect(customValueError(field({}), 'x'.repeat(501))).toBe('length');
  });
});

describe('isDateOnly', () => {
  it('rejects the right shape with the wrong day', () => {
    expect(isDateOnly('2026-13-01')).toBe(false);
    expect(isDateOnly('2026-12-31')).toBe(true);
  });
});

describe('validateCustomValues', () => {
  it('reports each field by its id and leaves the good ones out', () => {
    const fields = [
      field({ id: 'a', is_required: true }),
      field({ id: 'b', field_type: 'number' }),
    ];

    expect(validateCustomValues(fields, { a: 'قيمة', b: 'abc' })).toEqual({ b: 'number' });
    expect(validateCustomValues(fields, { a: '', b: '' })).toEqual({ a: 'required' });
  });
});

describe('customValuesForRecord', () => {
  it('reads each stored type back into the text the form edits', () => {
    const fields = [
      field({ id: 'text' }),
      field({ id: 'num', field_type: 'number' }),
      field({ id: 'day', field_type: 'date' }),
    ];
    const rows = [
      value({ field_id: 'text', record_id: 'r1', value_text: 'شركة النور' }),
      value({ field_id: 'num', record_id: 'r1', value_number: 3 }),
      value({ field_id: 'day', record_id: 'r1', value_date: '2026-12-31' }),
      value({ field_id: 'text', record_id: 'r2', value_text: 'سجل تاني' }),
    ];

    expect(customValuesForRecord(fields, rows, 'r1')).toEqual({
      text: 'شركة النور',
      num: '3',
      day: '2026-12-31',
    });
  });

  it('starts every field empty when the record has no values', () => {
    expect(emptyCustomValues([field({ id: 'a' })])).toEqual({ a: '' });
  });
});

describe('formatCustomValue', () => {
  it('leaves text alone and formats a number', () => {
    expect(formatCustomValue(field({}), 'شركة النور')).toBe('شركة النور');
    expect(formatCustomValue(field({ field_type: 'number' }), '1200')).toBe('1,200');
  });

  it('shows a date in Cairo, on the same day it was stored', () => {
    expect(formatCustomValue(field({ field_type: 'date' }), '2026-12-31')).toContain('٢٠٢٦');
  });

  it('returns nothing for an empty value', () => {
    expect(formatCustomValue(field({}), '  ')).toBe('');
  });
});

describe('fieldsForEntity', () => {
  it('keeps one entity and orders by position', () => {
    const fields = [
      field({ id: 'b', entity: 'lead', position: 20 }),
      field({ id: 'a', entity: 'lead', position: 10 }),
      field({ id: 'c', entity: 'deal', position: 5 }),
    ];

    expect(fieldsForEntity(fields, 'lead').map((row) => row.id)).toEqual(['a', 'b']);
    expect(fieldsForEntity(fields, 'deal').map((row) => row.id)).toEqual(['c']);
  });

  it('puts a new field after the last one of its entity', () => {
    const fields = [
      field({ id: 'a', entity: 'lead', position: 10 }),
      field({ id: 'b', entity: 'lead', position: 30 }),
      field({ id: 'c', entity: 'deal', position: 900 }),
    ];

    expect(nextFieldPosition(fields, 'lead')).toBe(40);
    expect(nextFieldPosition(fields, 'company')).toBe(10);
  });
});
