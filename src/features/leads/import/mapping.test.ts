import { describe, expect, it } from 'vitest';
import {
  buildDuplicateIndex,
  buildMappedRows,
  detectHeaderRowIndex,
  flagDuplicates,
  guessMapping,
  isImportableRow,
  reviewMapping,
} from './mapping';
import type { ColumnMapping, ExistingLeadKey } from './types';
import type { CustomField } from '../../customFields/types';

const HEADERS = ['الاسم', 'الموبايل', 'الإيميل', 'الشركة', 'المصدر', 'القيمة المتوقعة', 'ملاحظات'];

function mappingOf(headers: string[]): ColumnMapping {
  return guessMapping(headers);
}

describe('detectHeaderRowIndex', () => {
  it('skips a title row above the header', () => {
    const rows = [['تقرير الليدز'], ['الاسم', 'الموبايل', 'الإيميل'], ['أحمد', '01001234567', '']];
    expect(detectHeaderRowIndex(rows)).toBe(1);
  });

  it('falls back to the first row that has content', () => {
    expect(
      detectHeaderRowIndex([
        ['a', 'b'],
        ['1', '2'],
      ])
    ).toBe(0);
  });
});

describe('guessMapping', () => {
  it('maps Arabic headers to lead fields', () => {
    const mapping = mappingOf(HEADERS);
    expect(mapping).toEqual({
      0: 'name',
      1: 'phone',
      2: 'email',
      3: 'company',
      4: 'source',
      5: 'value',
      6: 'notes',
    });
  });

  it('maps English headers and ignores unknown columns', () => {
    const mapping = mappingOf(['Full Name', 'Mobile Number', 'E-mail', 'Random column']);
    expect(mapping).toEqual({ 0: 'name', 1: 'phone', 2: 'email', 3: '' });
  });

  it('never assigns the same field to two columns', () => {
    const mapping = mappingOf(['phone', 'mobile', 'email']);
    expect(mapping[0]).toBe('phone');
    expect(mapping[1]).toBe('');
  });
});

describe('reviewMapping', () => {
  it('reports unmapped columns and the required fields', () => {
    const header = ['الاسم', 'ملاحظة', 'عمود غريب'];
    const review = reviewMapping(header, { 0: 'name', 1: '', 2: '' });
    expect(review.unmappedColumns).toEqual([1, 2]);
    expect(review.missingName).toBe(false);
    expect(review.missingContact).toBe(true);
  });

  it('reports a missing name column and duplicate field mappings', () => {
    const header = ['اسم الشركة', 'الموبايل', 'الإيميل'];
    const review = reviewMapping(header, { 0: '', 1: 'email', 2: 'email' });
    expect(review.missingName).toBe(true);
    expect(review.duplicateFields).toEqual(['email']);
  });
});

describe('buildMappedRows', () => {
  it('normalises values and keeps clean rows importable', () => {
    const rows = [
      HEADERS,
      [
        'أحمد علي',
        '٠١٠٠١٢٣٤٥٦٧',
        ' Ahmed@Example.com ',
        'شركة النور',
        'واتساب مباشر',
        '1,500',
        'مهتم',
      ],
    ];
    const [row] = buildMappedRows(rows, 0, mappingOf(HEADERS));

    expect(row).toMatchObject({
      lineNumber: 2,
      name: 'أحمد علي',
      phone: '+201001234567',
      email: 'ahmed@example.com',
      companyName: 'شركة النور',
      source: 'whatsapp',
      amountMinor: 150000,
      notes: 'مهتم',
      issues: [],
    });
    expect(row && isImportableRow(row)).toBe(true);
  });

  it('flags rows with no name, no contact and bad values', () => {
    const rows = [
      ['الاسم', 'الموبايل', 'الإيميل', 'القيمة المتوقعة'],
      ['', '', '', ''],
      ['منى', '12345', 'منى', 'abc'],
    ];
    const mapped = buildMappedRows(rows, 0, mappingOf(rows[0] ?? []));

    expect(mapped).toHaveLength(1);
    expect(mapped[0]?.issues).toEqual([
      'invalid_phone',
      'invalid_email',
      'missing_contact',
      'invalid_value',
    ]);
    expect(mapped[0] && isImportableRow(mapped[0])).toBe(false);
  });

  it('skips blank rows and numbers them by spreadsheet line', () => {
    const rows = [
      ['الاسم', 'الإيميل'],
      ['سامي', 'samy@example.com'],
      ['', ''],
      ['هدى', 'hoda@example.com'],
    ];
    const mapped = buildMappedRows(rows, 0, mappingOf(rows[0] ?? []));
    expect(mapped.map((row) => row.lineNumber)).toEqual([2, 4]);
  });
});

describe('flagDuplicates', () => {
  const existing: ExistingLeadKey[] = [
    { id: '1', name: 'أحمد', phone: '+201001234567', email: 'ahmed@example.com' },
  ];

  it('flags an existing phone and an existing email', () => {
    const rows = [
      ['الاسم', 'الموبايل', 'الإيميل'],
      ['أحمد', '01001234567', ''],
      ['أحمد تاني', '', 'Ahmed@example.com'],
    ];
    const flagged = flagDuplicates(
      buildMappedRows(rows, 0, mappingOf(rows[0] ?? [])),
      buildDuplicateIndex(existing)
    );

    expect(flagged[0]?.issues).toContain('duplicate_existing');
    expect(flagged[1]?.issues).toContain('duplicate_existing');
  });

  it('flags a row repeated inside the same file', () => {
    const rows = [
      ['الاسم', 'الموبايل'],
      ['سامي', '01111111111'],
      ['سامي تاني', '01111111111'],
    ];
    const flagged = flagDuplicates(
      buildMappedRows(rows, 0, mappingOf(rows[0] ?? [])),
      buildDuplicateIndex([])
    );

    expect(flagged[0]?.issues).toEqual([]);
    expect(flagged[1]?.issues).toContain('duplicate_file');
  });
});

function customField(overrides: Partial<CustomField>): CustomField {
  return {
    id: 'cf-1',
    tenant_id: 't1',
    entity: 'lead',
    label: 'عدد الفروع',
    field_type: 'number',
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

describe('custom field columns', () => {
  it('maps a column whose header is a custom field label', () => {
    const mapping = guessMapping(['الاسم', 'الموبايل', 'عدد الفروع'], [customField({})]);

    expect(mapping).toEqual({ 0: 'name', 1: 'phone', 2: 'cf:cf-1' });
  });

  it('normalises the header before comparing, so an extra hamza still matches', () => {
    const mapping = guessMapping(['الاسم', 'الموبايل', 'عدد الفر وع'], [customField({})]);
    expect(mapping[2]).toBe('cf:cf-1');
  });

  it('keeps a built-in field and a custom field on separate columns', () => {
    const field = customField({ id: 'cf-2', label: 'ملاحظات المندوب', field_type: 'text' });
    const mapping = guessMapping(['الاسم', 'الموبايل', 'ملاحظات', 'ملاحظات المندوب'], [field]);

    expect(mapping).toEqual({ 0: 'name', 1: 'phone', 2: 'notes', 3: 'cf:cf-2' });
  });

  it('writes the cell into the row custom values', () => {
    const field = customField({});
    const rows = [
      ['الاسم', 'الموبايل', 'عدد الفروع'],
      ['سامي', '01111111111', '3'],
    ];
    const [row] = buildMappedRows(rows, 0, guessMapping(rows[0] ?? [], [field]), [field]);

    expect(row?.customValues).toEqual({ 'cf-1': '3' });
    expect(row?.issues).toEqual([]);
  });

  it('flags a row that leaves a required custom field empty', () => {
    const field = customField({ is_required: true });
    const rows = [
      ['الاسم', 'الموبايل', 'عدد الفروع'],
      ['سامي', '01111111111', ''],
    ];
    const [row] = buildMappedRows(rows, 0, guessMapping(rows[0] ?? [], [field]), [field]);

    expect(row?.issues).toContain('custom_required');
    expect(isImportableRow(row!)).toBe(false);
  });

  it('flags a value that does not match the field type', () => {
    const field = customField({ field_type: 'number' });
    const rows = [
      ['الاسم', 'الموبايل', 'عدد الفروع'],
      ['سامي', '01111111111', 'كتير'],
    ];
    const [row] = buildMappedRows(rows, 0, guessMapping(rows[0] ?? [], [field]), [field]);

    expect(row?.issues).toContain('custom_invalid');
  });

  it('names the required custom fields no column feeds', () => {
    const field = customField({ is_required: true });
    const review = reviewMapping(['الاسم', 'الموبايل'], guessMapping(['الاسم', 'الموبايل']), [
      field,
    ]);

    expect(review.missingRequiredCustom).toEqual(['عدد الفروع']);
  });

  it('does not complain when the required custom field has a column', () => {
    const field = customField({ is_required: true });
    const headers = ['الاسم', 'الموبايل', 'عدد الفروع'];
    const review = reviewMapping(headers, guessMapping(headers, [field]), [field]);

    expect(review.missingRequiredCustom).toEqual([]);
  });

  it('maps the professional lead columns: campaign, heat, purpose, developer, whatsapp', () => {
    const rows = [
      ['الاسم', 'الموبايل', 'رقم واتساب', 'الحملة', 'درجة الحرارة', 'غرض الشراء', 'المطور'],
      ['سامي', '01111111111', '01222222222', 'حملة الصيف', 'ساخن', 'استثمار', 'بالم هيلز'],
    ];
    const [row] = buildMappedRows(rows, 0, guessMapping(rows[0] ?? []));

    expect(row?.campaignName).toBe('حملة الصيف');
    expect(row?.heat).toBe('hot');
    expect(row?.purpose).toBe('investment');
    expect(row?.interestedDeveloper).toBe('بالم هيلز');
    expect(row?.whatsapp).toBe('+201222222222');
    expect(row?.issues).toEqual([]);
  });

  it('defaults heat to warm and purpose to null when the columns are absent', () => {
    const rows = [
      ['الاسم', 'الموبايل'],
      ['سامي', '01111111111'],
    ];
    const [row] = buildMappedRows(rows, 0, guessMapping(rows[0] ?? []));

    expect(row?.heat).toBe('warm');
    expect(row?.purpose).toBeNull();
    expect(row?.campaignName).toBeNull();
  });

  it('leaves the built-in import untouched when no custom field exists', () => {
    const rows = [
      ['الاسم', 'الموبايل'],
      ['سامي', '01111111111'],
    ];
    const [row] = buildMappedRows(rows, 0, guessMapping(rows[0] ?? []));

    expect(row?.customValues).toEqual({});
    expect(isImportableRow(row!)).toBe(true);
  });
});
