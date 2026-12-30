import { t } from '../../../i18n';
import {
  normalizeEmail,
  normalizePhone,
  normalizeText,
  parseAmountToMinor,
} from '../../../lib/normalize';
import { customValueError } from '../../customFields/validate';
import type { CustomField } from '../../customFields/types';
import type {
  ColumnMapping,
  ColumnTarget,
  ExistingLeadKey,
  LeadField,
  MappedLeadRow,
  MappingReview,
  RowIssueCode,
} from './types';

const NAME_MAX_LENGTH = 160;

/** Lower-cased, digit-normalised, diacritic-free key used to compare headers. */
export function normalizeHeaderKey(value: unknown): string {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const HEADER_ALIASES: Record<LeadField, string[]> = {
  name: [
    'name',
    'fullname',
    'customername',
    'leadname',
    'contactname',
    'الاسم',
    'اسم',
    'اسمالعميل',
    'اسمالليد',
    'الاسمالكامل',
    'اسمالشخص',
  ],
  phone: [
    'phone',
    'phonenumber',
    'mobile',
    'mobilenumber',
    'mob',
    'tel',
    'telephone',
    'whatsapp',
    'الهاتف',
    'الموبايل',
    'رقمالموبايل',
    'رقمالهاتف',
    'الجوال',
    'تليفون',
    'واتساب',
  ],
  email: [
    'email',
    'mail',
    'emailaddress',
    'الايميل',
    'الاميل',
    'البريد',
    'البريدالالكتروني',
    'ايميل',
  ],
  company: [
    'company',
    'companyname',
    'organization',
    'organisation',
    'account',
    'الشركه',
    'اسمالشركه',
    'جههالعمل',
    'اسمجههالعمل',
    'المؤسسه',
  ],
  source: ['source', 'leadsource', 'channel', 'المصدر', 'مصدرالليد', 'مصدر'],
  value: [
    'value',
    'amount',
    'dealvalue',
    'expectedvalue',
    'price',
    'القيمه',
    'القيمهمتوقعه',
    'القيمهالمتوقعه',
    'المبلغ',
    'قيمهالصفقه',
    'السعر',
  ],
  notes: ['notes', 'note', 'comment', 'comments', 'remark', 'ملاحظات', 'ملاحظه', 'تفاصيل', 'تعليق'],
  whatsapp: ['whatsappnumber', 'wa', 'رقم واتساب', 'واتس', 'رقمالواتساب'],
  campaign: ['campaign', 'campaignname', 'الحمله', 'حمله', 'اسم الحمله', 'الحملة التسويقية'],
  heat: ['heat', 'temperature', 'leadheat', 'درجه الحراره', 'الحراره', 'سخونه الليد'],
  purpose: ['purpose', 'buyingpurpose', 'الغرض', 'غرض الشراء', 'هدف الشراء'],
  developer: ['developer', 'interesteddeveloper', 'المطور', 'اسم المطور', 'المطور المهتم به'],
  city: ['city', 'governorate', 'المدينه', 'المحافظه', 'المدينة', 'المحافظة'],
};

const ALIAS_LOOKUP = new Map<string, LeadField>();
for (const [field, aliases] of Object.entries(HEADER_ALIASES) as Array<[LeadField, string[]]>) {
  for (const alias of aliases) {
    const key = normalizeHeaderKey(alias);
    if (!ALIAS_LOOKUP.has(key)) {
      ALIAS_LOOKUP.set(key, field);
    }
  }
}

function fieldForHeader(cell: string): LeadField | null {
  return ALIAS_LOOKUP.get(normalizeHeaderKey(cell)) ?? null;
}

/**
 * A custom field is matched by its own label, so a column called «عدد الفروع» feeds the
 * field with that name without the admin having to name it twice.
 */
function customFieldForHeader(cell: string, customFields: CustomField[]): CustomField | null {
  const key = normalizeHeaderKey(cell);
  if (!key) return null;
  return customFields.find((field) => normalizeHeaderKey(field.label) === key) ?? null;
}

function nonEmptyCells(row: string[] | undefined): number {
  if (!row) return 0;
  return row.filter((cell) => normalizeText(cell) !== '').length;
}

/**
 * The header row is usually the first row, but exports often carry a title row
 * above it. Look at the first ten rows and take the first one that names at
 * least two lead fields.
 */
export function detectHeaderRowIndex(rows: string[][]): number {
  const limit = Math.min(rows.length, 10);

  for (let index = 0; index < limit; index += 1) {
    const row = rows[index];
    if (!row) continue;
    const matched = row.filter((cell) => fieldForHeader(cell) !== null).length;
    if (matched >= 2) return index;
  }

  for (let index = 0; index < limit; index += 1) {
    if (nonEmptyCells(rows[index]) >= 2) return index;
  }

  return 0;
}

/** Best guess of which column holds which field, at most one column per field. */
export function guessMapping(headerRow: string[], customFields: CustomField[] = []): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<ColumnTarget>();

  headerRow.forEach((cell, columnIndex) => {
    const field = fieldForHeader(cell);
    if (field && !used.has(field)) {
      mapping[columnIndex] = field;
      used.add(field);
      return;
    }

    const custom = customFieldForHeader(cell, customFields);
    const target: ColumnTarget = custom ? `cf:${custom.id}` : '';
    if (target && !used.has(target)) {
      mapping[columnIndex] = target;
      used.add(target);
      return;
    }

    mapping[columnIndex] = '';
  });

  return mapping;
}

export function reviewMapping(
  headerRow: string[],
  mapping: ColumnMapping,
  customFields: CustomField[] = []
): MappingReview {
  const unmappedColumns: number[] = [];
  const seen = new Map<ColumnTarget, number>();
  const duplicateFields: ColumnTarget[] = [];

  headerRow.forEach((_, columnIndex) => {
    const field = mapping[columnIndex] ?? '';
    if (!field) {
      unmappedColumns.push(columnIndex);
      return;
    }
    const count = (seen.get(field) ?? 0) + 1;
    seen.set(field, count);
    if (count === 2) duplicateFields.push(field);
  });

  const missingRequiredCustom = customFields
    .filter((field) => field.is_required && !seen.has(`cf:${field.id}`))
    .map((field) => field.label);

  return {
    unmappedColumns,
    missingName: !seen.has('name'),
    missingContact: !seen.has('phone') && !seen.has('email'),
    duplicateFields,
    missingRequiredCustom,
  };
}

export function normalizeSource(value: unknown): string | null {
  const text = normalizeText(value);
  if (!text) return null;

  const key = normalizeHeaderKey(text);
  const sources: Record<string, string> = t.common.sources;

  for (const [sourceValue, label] of Object.entries(sources)) {
    if (normalizeHeaderKey(label) === key || normalizeHeaderKey(sourceValue) === key) {
      return sourceValue;
    }
  }

  return text;
}

/** Arabic or English heat wording to the stored value; unknown stays warm. */
export function normalizeHeat(value: unknown): string {
  const key = normalizeHeaderKey(value);
  if (['hot', 'ساخن', 'حار', 'عالي'].some((word) => normalizeHeaderKey(word) === key)) return 'hot';
  if (['cold', 'بارد', 'منخفض'].some((word) => normalizeHeaderKey(word) === key)) return 'cold';
  return 'warm';
}

/** Arabic or English purpose wording to the stored value, or null. */
export function normalizePurpose(value: unknown): string | null {
  const key = normalizeHeaderKey(value);
  if (!key) return null;
  if (['residence', 'سكن', 'سكني'].some((word) => normalizeHeaderKey(word) === key)) {
    return 'residence';
  }
  if (['investment', 'استثمار', 'استثماري'].some((word) => normalizeHeaderKey(word) === key)) {
    return 'investment';
  }
  if (['both', 'سكن واستثمار', 'الاتنين'].some((word) => normalizeHeaderKey(word) === key)) {
    return 'both';
  }
  return null;
}

function cellAt(row: string[], columnIndex: number | undefined): string {
  if (columnIndex === undefined) return '';
  return normalizeText(row[columnIndex]);
}

function columnForCustom(mapping: ColumnMapping, fieldId: string): number | undefined {
  const target = `cf:${fieldId}`;
  for (const [key, value] of Object.entries(mapping)) {
    if (value === target) return Number(key);
  }
  return undefined;
}

function columnFor(mapping: ColumnMapping, field: LeadField): number | undefined {
  for (const [key, value] of Object.entries(mapping)) {
    if (value === field) return Number(key);
  }
  return undefined;
}

/** Turns raw sheet rows into lead rows with per-row issues, no dedupe yet. */
export function buildMappedRows(
  rows: string[][],
  headerRowIndex: number,
  mapping: ColumnMapping,
  customFields: CustomField[] = []
): MappedLeadRow[] {
  const columns = {
    name: columnFor(mapping, 'name'),
    phone: columnFor(mapping, 'phone'),
    email: columnFor(mapping, 'email'),
    company: columnFor(mapping, 'company'),
    source: columnFor(mapping, 'source'),
    whatsapp: columnFor(mapping, 'whatsapp'),
    campaign: columnFor(mapping, 'campaign'),
    heat: columnFor(mapping, 'heat'),
    purpose: columnFor(mapping, 'purpose'),
    developer: columnFor(mapping, 'developer'),
    city: columnFor(mapping, 'city'),
    value: columnFor(mapping, 'value'),
    notes: columnFor(mapping, 'notes'),
  };

  const mapped: MappedLeadRow[] = [];

  for (let index = headerRowIndex + 1; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row || row.every((cell) => normalizeText(cell) === '')) continue;

    const issues: RowIssueCode[] = [];

    const name = cellAt(row, columns.name);
    const rawPhone = cellAt(row, columns.phone);
    const rawEmail = cellAt(row, columns.email);
    const rawValue = cellAt(row, columns.value);

    const phone = normalizePhone(rawPhone);
    const email = normalizeEmail(rawEmail);
    const amountMinor = parseAmountToMinor(rawValue);

    if (!name) issues.push('missing_name');
    if (name.length > NAME_MAX_LENGTH) issues.push('name_too_long');
    if (rawPhone && !phone) issues.push('invalid_phone');
    if (rawEmail && !email) issues.push('invalid_email');
    if (!phone && !email) issues.push('missing_contact');
    if (rawValue && amountMinor === null) issues.push('invalid_value');

    const customValues: Record<string, string> = {};
    let customRequiredMissing = false;
    let customInvalid = false;

    for (const field of customFields) {
      const column = columnForCustom(mapping, field.id);
      const raw = cellAt(row, column);
      const error = customValueError(field, raw);

      if (error === 'required') customRequiredMissing = true;
      if (error && error !== 'required') customInvalid = true;
      if (raw !== '') customValues[field.id] = raw;
    }

    if (customRequiredMissing) issues.push('custom_required');
    if (customInvalid) issues.push('custom_invalid');

    mapped.push({
      lineNumber: index + 1,
      name,
      phone,
      email,
      companyName: cellAt(row, columns.company) || null,
      whatsapp: normalizePhone(cellAt(row, columns.whatsapp)),
      source: normalizeSource(cellAt(row, columns.source)),
      campaignName: cellAt(row, columns.campaign) || null,
      heat: normalizeHeat(cellAt(row, columns.heat)),
      purpose: normalizePurpose(cellAt(row, columns.purpose)),
      interestedDeveloper: cellAt(row, columns.developer) || null,
      city: cellAt(row, columns.city) || null,
      amountMinor,
      notes: cellAt(row, columns.notes) || null,
      customValues,
      issues,
    });
  }

  return mapped;
}

export interface DuplicateIndex {
  phones: Set<string>;
  emails: Set<string>;
}

export function buildDuplicateIndex(existing: ExistingLeadKey[]): DuplicateIndex {
  const index: DuplicateIndex = { phones: new Set(), emails: new Set() };

  for (const lead of existing) {
    const phone = normalizePhone(lead.phone);
    if (phone) index.phones.add(phone);
    const email = normalizeEmail(lead.email);
    if (email) index.emails.add(email);
  }

  return index;
}

/**
 * Flags rows that repeat an existing lead (phone first, then email) and rows
 * that repeat an earlier row of the same file.
 */
export function flagDuplicates(rows: MappedLeadRow[], index: DuplicateIndex): MappedLeadRow[] {
  const seenPhones = new Set<string>();
  const seenEmails = new Set<string>();

  return rows.map((row) => {
    const issues = [...row.issues];
    const duplicateExisting =
      (row.phone !== null && index.phones.has(row.phone)) ||
      (row.email !== null && index.emails.has(row.email));
    const duplicateInFile =
      (row.phone !== null && seenPhones.has(row.phone)) ||
      (row.email !== null && seenEmails.has(row.email));

    if (duplicateExisting) {
      issues.push('duplicate_existing');
    } else if (duplicateInFile) {
      issues.push('duplicate_file');
    }

    if (row.phone) seenPhones.add(row.phone);
    if (row.email) seenEmails.add(row.email);

    return { ...row, issues };
  });
}

export function hasBlockingIssue(row: MappedLeadRow): boolean {
  return row.issues.some((issue) => issue !== 'duplicate_existing' && issue !== 'duplicate_file');
}

export function isDuplicateRow(row: MappedLeadRow): boolean {
  return row.issues.some((issue) => issue === 'duplicate_existing' || issue === 'duplicate_file');
}

export function isImportableRow(row: MappedLeadRow): boolean {
  return !hasBlockingIssue(row) && !isDuplicateRow(row);
}
