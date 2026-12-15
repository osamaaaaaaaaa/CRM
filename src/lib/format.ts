const egpFormatter = new Intl.NumberFormat('ar-EG-u-nu-latn', {
  style: 'currency',
  currency: 'EGP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatMoneyEGP(amountMinor: number | null | undefined): string {
  if (amountMinor === null || amountMinor === undefined) {
    return egpFormatter.format(0);
  }
  return egpFormatter.format(amountMinor / 100);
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
