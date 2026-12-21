import { numberLocale } from '../../lib/locale';
/**
 * Invoice arithmetic, in integer piastres only.
 *
 * The same rules are enforced in the database triggers of
 * `supabase/migrations/20261215180600_invoices.sql`; these functions exist so the editor
 * can show the total before it saves, and so the rule has a unit test.
 *
 *   line_total = round_half_up(unit_price_minor * quantity_milli / 1000)
 *   subtotal   = sum(line_total)
 *   discount   = min(discount, subtotal)
 *   vat        = round_half_up((subtotal - discount) * vat_rate_bp / 10000)
 *   total      = subtotal - discount + vat
 *
 * round_half_up(a, b) = floor((a + b / 2) / b) for non-negative integers and an even b,
 * so nothing ever passes through a float.
 */

/** Egyptian standard VAT rate, in basis points: 14%. */
export const DEFAULT_VAT_RATE_BP = 1400;

/** Quantity is stored in thousandths, so 1.5 units is 1500. */
export const QUANTITY_SCALE = 1000;

export function roundHalfUp(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Math.floor((numerator + denominator / 2) / denominator);
}

export function lineTotalMinor(unitPriceMinor: number, quantityMilli: number): number {
  const price = Number.isFinite(unitPriceMinor) ? Math.max(0, Math.round(unitPriceMinor)) : 0;
  const quantity = Number.isFinite(quantityMilli) ? Math.max(0, Math.round(quantityMilli)) : 0;
  return roundHalfUp(price * quantity, QUANTITY_SCALE);
}

export function vatMinorForBase(baseMinor: number, rateBp: number): number {
  const base = Math.max(0, Math.round(baseMinor));
  const rate = Number.isFinite(rateBp) ? Math.max(0, Math.round(rateBp)) : 0;
  return roundHalfUp(base * rate, 10000);
}

export interface InvoiceTotals {
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
}

export function computeInvoiceTotals(
  lines: readonly { quantity_milli: number; unit_price_minor: number }[],
  discountMinor: number,
  rateBp: number
): InvoiceTotals {
  const subtotalMinor = lines.reduce(
    (sum, line) => sum + lineTotalMinor(line.unit_price_minor, line.quantity_milli),
    0
  );
  const discount = Math.min(Math.max(0, Math.round(discountMinor || 0)), subtotalMinor);
  const base = subtotalMinor - discount;
  const vatMinor = vatMinorForBase(base, rateBp);
  return { subtotalMinor, discountMinor: discount, vatMinor, totalMinor: base + vatMinor };
}

/** Arabic-Indic digits, because that is what an Egyptian keyboard produces. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

/** "1.5" or "1,5" or "١٫٥" -> 1500. Anything else, or zero, -> null. */
export function parseQuantityToMilli(value: string): number | null {
  const cleaned = normalizeDigits(value)
    .replace(/\u066b/g, '.')
    .replace(/,/g, '.')
    .trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,3})?$/.test(cleaned)) return null;

  const [whole, fraction = ''] = cleaned.split('.');
  const milli = Number(whole) * QUANTITY_SCALE + Number(fraction.padEnd(3, '0'));
  if (!Number.isSafeInteger(milli) || milli <= 0) return null;
  return milli;
}

/** 1500 -> "1.5", 1000 -> "1". Used to fill the editor's quantity field. */
export function quantityMilliToInput(quantityMilli: number): string {
  const safe = Math.max(0, Math.round(quantityMilli));
  const whole = Math.floor(safe / QUANTITY_SCALE);
  const fraction = safe % QUANTITY_SCALE;
  if (fraction === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(3, '0').replace(/0+$/, '')}`;
}

const quantityFormatter = new Intl.NumberFormat(numberLocale(), {
  maximumFractionDigits: 3,
});

/** 1500 -> "1.5" in the reader's digits. */
export function formatQuantity(quantityMilli: number): string {
  return quantityFormatter.format(quantityMilli / QUANTITY_SCALE);
}

/** Piastres as a plain decimal string with two places, for the e-invoicing export. */
export function minorToDecimalString(amountMinor: number): string {
  const safe = Math.round(amountMinor);
  const sign = safe < 0 ? '-' : '';
  const absolute = Math.abs(safe);
  const whole = Math.floor(absolute / 100);
  const fraction = absolute % 100;
  return `${sign}${whole}.${String(fraction).padStart(2, '0')}`;
}

/** Thousandths as an exact decimal string, for the e-invoicing export: 1500 -> "1.5". */
export function quantityMilliToDecimalString(quantityMilli: number): string {
  const safe = Math.max(0, Math.round(quantityMilli));
  const whole = Math.floor(safe / QUANTITY_SCALE);
  const fraction = safe % QUANTITY_SCALE;
  if (fraction === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(3, '0').replace(/0+$/, '')}`;
}
