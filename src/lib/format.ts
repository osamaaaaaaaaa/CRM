/**
 * How money and dates read, in one place.
 *
 * Money has one shape in the whole product: thousands separators, always two decimals, and
 * the currency written once after the number.
 *
 * Dates read in Arabic-Indic digits with the month spelled out, the way an Egyptian office
 * writes ١٧ ديسمبر ٢٠٢٦.
 */
const moneyFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** The currency, printed once, after the amount. */
const CURRENCY = 'ج.م.';

const dateFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('ar-EG', {
  timeZone: 'Africa/Cairo',
  hour: '2-digit',
  minute: '2-digit',
});

/** `YYYY-MM-DD` in Cairo, the key a day is grouped by. */
const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function formatMoneyEGP(amountMinor: number | null | undefined): string {
  const minor = typeof amountMinor === 'number' && Number.isFinite(amountMinor) ? amountMinor : 0;
  return `${moneyFormatter.format(minor / 100)} ${CURRENCY}`;
}

/** A share of a hundred as a percentage: 2.5 → `2.5٪`, so it cannot be read as an amount. */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${percentFormatter.format(value)}٪`;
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
  return dateFormatter.format(date);
}

export function formatCairoDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return dateTimeFormatter.format(date);
}

export function formatCairoTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return timeFormatter.format(date);
}

/** The calendar day a timestamp falls on in Cairo, as `YYYY-MM-DD`. */
export function cairoDayKey(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return dayKeyFormatter.format(date);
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
