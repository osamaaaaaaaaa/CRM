import { roundHalfUp } from '../invoices/totals';
import { t } from '../../i18n';

/** A share is a percentage in basis points: 60% is 6000, and 100% is 10000. */
export const SHARE_BPS = 10000;

/**
 * The commission a rate produces on a deal, in integer piastres.
 *
 * This is the client-side twin of `private.commission_expected_minor()` in
 * `20261219060000_commissions_library_dormant_leads.sql`: the same round-half-up integer
 * arithmetic the invoice totals use, so the sheet can show the amount before it saves and
 * the database computes the same number.
 */
export function expectedCommissionMinor(baseMinor: number, rateBp: number): number {
  const base = Number.isFinite(baseMinor) ? Math.max(0, Math.round(baseMinor)) : 0;
  const rate = Number.isFinite(rateBp) ? Math.max(0, Math.round(rateBp)) : 0;
  return roundHalfUp(base * rate, SHARE_BPS);
}

export interface SplitInput {
  agentId: string;
  shareBp: number;
}

export interface SplitShare extends SplitInput {
  amountMinor: number;
}

/**
 * Split a commission between agents without losing a piastre.
 *
 * Every share but the last is rounded half up; when the shares add up to the whole
 * commission, the last one takes the remainder, which is exactly what the database
 * trigger does. When the shares add up to less than 100%, the unallocated part stays
 * unallocated and is shown as such rather than silently handed to the last agent.
 */
export function splitCommission(
  expectedMinor: number,
  shares: readonly SplitInput[]
): SplitShare[] {
  const expected = Math.max(0, Math.round(expectedMinor || 0));
  const clean = shares.filter((share) => share.agentId && share.shareBp > 0);
  const totalBp = clean.reduce((sum, share) => sum + share.shareBp, 0);

  return clean.map((share, index) => {
    if (index === clean.length - 1 && totalBp === SHARE_BPS) {
      const taken = clean
        .slice(0, -1)
        .reduce((sum, item) => sum + roundHalfUp(expected * item.shareBp, SHARE_BPS), 0);
      return { ...share, amountMinor: Math.max(0, expected - taken) };
    }
    return { ...share, amountMinor: roundHalfUp(expected * share.shareBp, SHARE_BPS) };
  });
}

/** "60" or "33.33" as basis points; anything outside 0..100 is null. */
export function percentToBp(value: string): number | null {
  const trimmed = value.trim().replace(',', '.');
  if (!trimmed) return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(trimmed)) return null;
  const bp = Math.round(Number(trimmed) * 100);
  if (!Number.isSafeInteger(bp) || bp < 0 || bp > SHARE_BPS) return null;
  return bp;
}

/** 6000 -> "60", 3333 -> "33.33". */
export function bpToPercent(bp: number | null | undefined): string {
  if (bp === null || bp === undefined || !Number.isFinite(bp)) return '';
  const percent = bp / 100;
  return Number.isInteger(percent) ? String(percent) : String(Number(percent.toFixed(2)));
}

/** 250 -> "2.5%". */
export function formatRateBp(bp: number | null | undefined): string {
  if (bp === null || bp === undefined) return '—';
  return `${bpToPercent(bp)}${t.common.percentSuffix}`;
}
