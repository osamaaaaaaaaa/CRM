import { getLang, t } from '../i18n';

/**
 * How money and dates read, in one place.
 *
 * Money has one shape in the whole product: thousands separators, always two decimals, and the
 * currency written once after the number.
 *
 * Arabic reads in Arabic-Indic digits with the month spelled out, the way an Egyptian office
 * writes ١٧ ديسمبر ٢٠٢٦. English reads the same day as 17 December 2026 with Latin digits, and
 * the currency becomes EGP. The formatters are rebuilt when the language changes rather than
 * fixed at import, so a switch cannot leave a screen formatting in the old language.
 */
const CAIRO = 'Africa/Cairo';

interface Formatters {
  money: Intl.NumberFormat;
  percent: Intl.NumberFormat;
  date: Intl.DateTimeFormat;
  dateTime: Intl.DateTimeFormat;
  time: Intl.DateTimeFormat;
  dayKey: Intl.DateTimeFormat;
}

function build(lang: 'ar' | 'en'): Formatters {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';
  const timeLocale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return {
    money: new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    percent: new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }),
    date: new Intl.DateTimeFormat(locale, {
      timeZone: CAIRO,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    dateTime: new Intl.DateTimeFormat(locale, {
      timeZone: CAIRO,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    time: new Intl.DateTimeFormat(timeLocale, {
      timeZone: CAIRO,
      hour: '2-digit',
      minute: '2-digit',
    }),
    dayKey: new Intl.DateTimeFormat('en-CA', {
      timeZone: CAIRO,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }),
  };
}

let cached: { lang: 'ar' | 'en'; formatters: Formatters } | null = null;

function f(): Formatters {
  const lang = getLang();
  if (!cached || cached.lang !== lang) cached = { lang, formatters: build(lang) };
  return cached.formatters;
}

export function formatMoneyEGP(amountMinor: number | null | undefined): string {
  const minor = typeof amountMinor === 'number' && Number.isFinite(amountMinor) ? amountMinor : 0;
  return `${f().money.format(minor / 100)} ${t.common.currencySuffix}`;
}

/** A share of a hundred as a percentage: 2.5 → `2.5٪`, so it cannot be read as an amount. */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${f().percent.format(value)}${t.common.percentSuffix}`;
}

export function parseEgpToMinor(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

export function minorToEgpInput(amountMinor: number | null | undefined): string {
  if (amountMinor === null || amountMinor === undefined || amountMinor === 0) return '';
  return String(amountMinor / 100);
}

export function formatCairoDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return f().date.format(date);
}

export function formatCairoDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return f().dateTime.format(date);
}

export function formatCairoTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return f().time.format(date);
}

/** The calendar day a timestamp falls on in Cairo, as `YYYY-MM-DD`. */
export function cairoDayKey(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return f().dayKey.format(date);
}

export function toWhatsAppUrl(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}`;
}

export function isOverdue(
  dueIso: string | null | undefined,
  completedIso?: string | null
): boolean {
  if (!dueIso || completedIso) return false;
  const due = new Date(dueIso).getTime();
  if (Number.isNaN(due)) return false;
  return due < Date.now();
}

export function isTodayInCairo(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return false;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(target) === fmt.format(new Date());
}
