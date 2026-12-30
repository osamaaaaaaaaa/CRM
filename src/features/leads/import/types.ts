export type LeadField =
  | 'name'
  | 'phone'
  | 'whatsapp'
  | 'email'
  | 'company'
  | 'source'
  | 'campaign'
  | 'heat'
  | 'purpose'
  | 'developer'
  | 'city'
  | 'value'
  | 'notes';

export const LEAD_IMPORT_FIELDS: readonly LeadField[] = [
  'name',
  'phone',
  'whatsapp',
  'email',
  'company',
  'source',
  'campaign',
  'heat',
  'purpose',
  'developer',
  'city',
  'value',
  'notes',
];

/** A custom field column: `cf:` followed by the field's id. */
export type CustomFieldColumn = `cf:${string}`;

/** What one column of the file is mapped to: a built-in field, a custom field, or nothing. */
export type ColumnTarget = LeadField | CustomFieldColumn | '';

/** Column index (in the detected header row) to what it feeds, or '' for ignored. */
export type ColumnMapping = Record<number, ColumnTarget>;

export function isCustomFieldColumn(value: string): value is CustomFieldColumn {
  return value.startsWith('cf:');
}

export function customFieldIdFromColumn(value: CustomFieldColumn): string {
  return value.slice(3);
}

export function columnForCustomField(fieldId: string): CustomFieldColumn {
  return `cf:${fieldId}`;
}

export type RowIssueCode =
  | 'missing_name'
  | 'missing_contact'
  | 'invalid_phone'
  | 'invalid_email'
  | 'invalid_value'
  | 'name_too_long'
  | 'duplicate_existing'
  | 'duplicate_file'
  | 'custom_required'
  | 'custom_invalid';

export const DUPLICATE_ISSUES: readonly RowIssueCode[] = ['duplicate_existing', 'duplicate_file'];

export interface MappedLeadRow {
  lineNumber: number;
  name: string;
  phone: string | null;
  email: string | null;
  companyName: string | null;
  whatsapp: string | null;
  source: string | null;
  campaignName: string | null;
  heat: string;
  purpose: string | null;
  interestedDeveloper: string | null;
  city: string | null;
  amountMinor: number | null;
  notes: string | null;
  /** Custom field id to the raw cell text. Empty cells are left out. */
  customValues: Record<string, string>;
  issues: RowIssueCode[];
}

export interface MappingReview {
  unmappedColumns: number[];
  missingName: boolean;
  missingContact: boolean;
  duplicateFields: ColumnTarget[];
  /** Required custom fields that no column feeds, so the import cannot satisfy them. */
  missingRequiredCustom: string[];
}

export interface ExistingLeadKey {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}

export interface ImportFailure {
  lineNumber: number;
  reason: string;
}

export interface ImportSummary {
  imported: number;
  skippedDuplicates: number;
  failed: ImportFailure[];
  /** Rows that landed but whose custom field values could not be saved. */
  warnings: ImportFailure[];
}
