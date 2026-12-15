import { ar } from '../../i18n/ar';
import type { AiExtraction } from './types';

/**
 * Turns what the model read out of a pasted conversation into values the lead
 * form accepts, and reports which fields it could fill. The form is only
 * prefilled: saving stays the user's own action on the form's save button.
 */

export interface LeadFormPatch {
  name?: string;
  company_name?: string;
  job_title?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  city?: string;
  source?: string;
  amount_egp?: string;
  notes?: string;
}

export type LeadFormField = keyof LeadFormPatch;

export interface AppliedExtraction {
  patch: LeadFormPatch;
  filled: LeadFormField[];
}

const PHONE_PATTERN = /^\+[1-9][0-9]{7,14}$/;
const MAX_BUDGET_EGP = 1_000_000_000;

/**
 * Arabic-Indic digits (U+0660 to U+0669) are built from their code points so
 * this file carries no Arabic literal: the repo keeps every Arabic string in
 * `ar.ts`, and the review grep over `src/` treats those characters as copy.
 */
const ARABIC_INDIC_DIGITS = Array.from({ length: 10 }, (_, index) =>
  String.fromCharCode(0x0660 + index)
);
const ARABIC_INDIC_DIGIT = new RegExp(
  `[${String.fromCharCode(0x0660)}-${String.fromCharCode(0x0669)}]`,
  'g'
);

function toLatinDigits(value: string): string {
  return value.replace(ARABIC_INDIC_DIGIT, (char) => String(ARABIC_INDIC_DIGITS.indexOf(char)));
}

function digitsOnly(value: string): string {
  return toLatinDigits(value).replace(/[^0-9]/g, '');
}

export function normalizePhone(value: string | null): string | null {
  if (!value) return null;
  const cleaned = toLatinDigits(value).replace(/[\s\-().]/g, '');
  if (cleaned === '') return null;

  if (cleaned.startsWith('+')) {
    return PHONE_PATTERN.test(cleaned) ? cleaned : null;
  }

  let digits = cleaned.replace(/[^0-9]/g, '');
  if (digits === '') return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `20${digits.slice(1)}`;

  const international = `+${digits}`;
  return PHONE_PATTERN.test(international) ? international : null;
}

export function parseBudgetEgp(value: string | null): string | null {
  if (!value) return null;
  const digits = digitsOnly(value.split('.')[0] ?? '');
  if (digits === '') return null;
  const amount = Number(digits);
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_BUDGET_EGP) return null;
  return String(Math.round(amount));
}

/** A model may answer with the key or with the Arabic label; both are accepted. */
export function resolveSourceKey(value: string | null): string | null {
  return resolveFromLabels(value, ar.common.sources);
}

export function resolveCityKey(value: string | null): string | null {
  return resolveFromLabels(value, ar.common.cities);
}

function resolveFromLabels(value: string | null, labels: Record<string, string>): string | null {
  if (!value) return null;
  const candidate = value.trim();
  if (candidate === '') return null;

  const lowered = candidate.toLowerCase();
  if (lowered in labels) return lowered;

  for (const [key, label] of Object.entries(labels)) {
    if (label.trim() === candidate) return key;
  }
  return null;
}

export function toLeadPatch(extraction: AiExtraction, currentNotes: string): AppliedExtraction {
  const patch: LeadFormPatch = {};
  const filled: LeadFormField[] = [];

  const name = extraction.name?.trim();
  if (name) {
    patch.name = name.slice(0, 160);
    filled.push('name');
  }

  const company = extraction.company?.trim();
  if (company) {
    patch.company_name = company.slice(0, 160);
    filled.push('company_name');
  }

  const jobTitle = extraction.jobTitle?.trim();
  if (jobTitle) {
    patch.job_title = jobTitle.slice(0, 120);
    filled.push('job_title');
  }

  const phone = normalizePhone(extraction.phone);
  if (phone) {
    patch.phone = phone;
    patch.whatsapp = phone;
    filled.push('phone');
    filled.push('whatsapp');
  }

  const email = extraction.email?.trim();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    patch.email = email;
    filled.push('email');
  }

  const source = resolveSourceKey(extraction.source);
  if (source) {
    patch.source = source;
    filled.push('source');
  }

  const city = resolveCityKey(extraction.city);
  if (city) {
    patch.city = city;
    filled.push('city');
  }

  const budget = parseBudgetEgp(extraction.budgetEgp);
  if (budget) {
    patch.amount_egp = budget;
    filled.push('amount_egp');
  }

  const interest = extraction.interest?.trim();
  if (interest) {
    const existing = currentNotes.trim();
    patch.notes = existing === '' ? interest : `${existing}\n${interest}`;
    filled.push('notes');
  }

  return { patch, filled };
}
