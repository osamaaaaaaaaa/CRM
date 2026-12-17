import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import {
  formatCairoDate,
  formatCairoDateTime,
  formatMoneyEGP,
  formatPercent,
} from '../../lib/format';

/**
 * Reading a log row: the audited table, the record it points at, the field names and the
 * values, in Arabic. Everything user-visible comes from `ar.ts`; this file only decides
 * which string or formatter applies.
 */

/** The tables the audit triggers watch, in the order the filter offers them. */
export const AUDITED_TABLES = [
  'leads',
  'deals',
  'contacts',
  'companies',
  'quotations',
  'invoices',
  'units',
  'projects',
  'payment_plans',
  'installments',
  'call_recordings',
] as const;

const RECORD_PATHS: Record<string, string> = {
  leads: '/leads',
  deals: '/deals',
  contacts: '/contacts',
  companies: '/companies',
  quotations: '/quotations',
  invoices: '/invoices',
  units: '/units',
  projects: '/projects',
  call_recordings: '/calls',
};

export function tableLabel(table: string): string {
  const map: Record<string, string> = ar.activityLog.tables;
  // An audited table with no Arabic name yet reads as "سجل" rather than as its English name
  // dropped into the middle of an Arabic sentence.
  return map[table] ?? ar.activityLog.unknownTable;
}

/** The record's own screen, when it has one. Payment plans and installments live inside a deal. */
export function recordPath(table: string, id: string): string | null {
  const base = RECORD_PATHS[table];
  return base ? `${base}/${id}` : null;
}

export function actionLabel(action: string): string {
  const map: Record<string, string> = ar.activityLog.actions;
  return map[action] ?? action;
}

export function actionTone(action: string): string {
  switch (action) {
    case 'insert':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'delete':
      return 'border-rose-200 bg-rose-50 text-rose-700';
    default:
      return 'border-blue-200 bg-blue-50 text-blue-700';
  }
}

export function fieldLabel(field: string): string {
  const map: Record<string, string> = ar.activityLog.fields;
  return map[field] ?? ar.activityLog.unknownField;
}

const ENUM_LABELS: Record<string, Record<string, string>> = {
  'leads.status': ar.leads.statuses,
  'invoices.status': ar.invoices.statuses,
  'quotations.status': ar.quotations.statuses,
  'units.status': ar.units.statuses,
  'units.unit_type': ar.units.types,
  'invoices.eta_status': ar.invoices.eta.statuses,
  'installments.kind': ar.activityLog.kinds,
  'payment_plans.frequency': ar.paymentPlans.frequencies,
  'call_recordings.status': ar.calls.statuses,
};

const PRIORITY_TABLES = new Set(['leads', 'deals', 'activities']);

const TEXT_LIMIT = 120;

/**
 * A jsonb value read as a sentence. The call analysis is the one that used to arrive as raw
 * JSON in the middle of an Arabic line: its tone, intent and summary are the parts a person
 * reads, so they are printed as those parts and the rest of the object is left alone.
 */
function objectValue(field: string, value: Record<string, unknown>): string {
  if (field === 'analysis') {
    const parts: string[] = [];
    const tone = value.tone;
    if (typeof tone === 'string' && tone.trim() !== '') {
      const tones: Record<string, string> = ar.calls.tones;
      parts.push(fillTemplate(ar.activityLog.analysisTone, { tone: tones[tone] ?? tone }));
    }
    const intent = value.intent_score;
    if (typeof intent === 'number') {
      parts.push(fillTemplate(ar.activityLog.analysisIntent, { score: String(intent) }));
    }
    const summary = value.summary;
    if (typeof summary === 'string' && summary.trim() !== '') {
      parts.push(
        summary.length > TEXT_LIMIT ? `${summary.slice(0, TEXT_LIMIT).trimEnd()}…` : summary
      );
    }
    if (parts.length > 0) return parts.join(ar.common.listSeparator);
  }

  const entries = Object.entries(value).filter(([, item]) => item !== null && item !== undefined);
  return fillTemplate(ar.activityLog.objectValue, { count: String(entries.length) });
}

/** A uuid in the before/after values, shown as the person it names when we know them. */
function personOrId(value: string, people: Record<string, string>): string {
  return people[value] ?? value;
}

export function formatFieldValue(
  table: string,
  field: string,
  value: unknown,
  people: Record<string, string> = {}
): string {
  if (value === null || value === undefined) return ar.activityLog.valueEmpty;

  if (typeof value === 'boolean') {
    return value ? ar.activityLog.yes : ar.activityLog.no;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return ar.activityLog.valueEmpty;
    if (value.some((item) => typeof item === 'object' && item !== null)) {
      return fillTemplate(ar.activityLog.objectValue, { count: String(value.length) });
    }
    return value.map((item) => String(item)).join(ar.common.listSeparator);
  }

  if (typeof value === 'object') {
    return objectValue(field, value as Record<string, unknown>);
  }

  if (typeof value === 'number' && field.endsWith('_minor')) {
    return formatMoneyEGP(value);
  }

  const text = String(value);

  if (text === '') return ar.activityLog.valueEmpty;

  const enumMap = ENUM_LABELS[`${table}.${field}`];
  if (enumMap && enumMap[text]) return enumMap[text];

  if (field === 'priority' && PRIORITY_TABLES.has(table)) {
    const priorities: Record<string, string> = ar.common.priorities;
    if (priorities[text]) return priorities[text];
  }

  if (field.endsWith('_at')) return formatCairoDateTime(text);
  if (field.endsWith('_date') || field === 'valid_until' || field === 'start_date') {
    return formatCairoDate(text);
  }

  if (field.endsWith('_id')) return personOrId(text, people);

  if (field === 'tone') {
    const tones: Record<string, string> = ar.calls.tones;
    if (tones[text]) return tones[text];
  }

  if (field === 'talk_ratio') {
    const ratio = Number(text);
    if (Number.isFinite(ratio)) return formatPercent(ratio * 100);
  }

  return text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT).trimEnd()}…` : text;
}

/**
 * The field that names a record to a person, so a row reads "عميل أ" and not a uuid.
 * Falls back to the id when the record has nothing better.
 */
const TITLE_FIELDS = ['name', 'title', 'number', 'code', 'buyer_name', 'subject'];

/**
 * What a row points at, said the way a person would say it: the record's own name when the
 * log kept one, and otherwise the kind of record it was. Never a cut-off uuid.
 */
export function recordReference(row: {
  table_name: string;
  after_values: unknown;
  before_values: unknown;
}): string {
  const after = (row.after_values ?? null) as Record<string, unknown> | null;
  const before = (row.before_values ?? null) as Record<string, unknown> | null;
  for (const values of [after, before]) {
    if (!values || typeof values !== 'object' || Array.isArray(values)) continue;
    for (const field of TITLE_FIELDS) {
      const value = values[field];
      if (typeof value === 'string' && value.trim() !== '') return value.trim();
    }
  }
  return tableLabel(row.table_name);
}

export function recordTitle(values: Record<string, unknown> | null, fallbackId: string): string {
  if (values) {
    for (const field of TITLE_FIELDS) {
      const value = values[field];
      if (typeof value === 'string' && value.trim() !== '') return value;
    }
  }
  return fallbackId;
}
