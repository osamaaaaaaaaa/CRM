import { ar } from '../../i18n/ar';
import { formatCairoDate, formatCairoDateTime, formatMoneyEGP } from '../../lib/format';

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
};

export function tableLabel(table: string): string {
  const map: Record<string, string> = ar.activityLog.tables;
  return map[table] ?? table;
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
  return map[field] ?? field;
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
};

const PRIORITY_TABLES = new Set(['leads', 'deals', 'activities']);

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
    return value.length === 0
      ? ar.activityLog.valueEmpty
      : value.map((item) => String(item)).join(ar.common.listSeparator);
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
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

  return text;
}

/**
 * The field that names a record to a person, so a row reads "عميل أ" and not a uuid.
 * Falls back to the id when the record has nothing better.
 */
const TITLE_FIELDS = ['name', 'title', 'number', 'code', 'buyer_name', 'subject'];

export function recordTitle(values: Record<string, unknown> | null, fallbackId: string): string {
  if (values) {
    for (const field of TITLE_FIELDS) {
      const value = values[field];
      if (typeof value === 'string' && value.trim() !== '') return value;
    }
  }
  return fallbackId;
}
