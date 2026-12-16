import { describe, expect, it } from 'vitest';
import {
  isBillingInterval,
  isPaymentMethod,
  isPlanCode,
  isReadOnly,
  isTrialEndingSoon,
  planPriceMinor,
  statusTone,
  usagePercent,
} from './types';
import { intervalLabel, paymentMethodLabel, planName, planTagline, statusLabel } from './labels';

describe('subscription state', () => {
  it('reads an expired or canceled subscription as read-only', () => {
    expect(isReadOnly('expired')).toBe(true);
    expect(isReadOnly('canceled')).toBe(true);
    expect(isReadOnly('trialing')).toBe(false);
    expect(isReadOnly('active')).toBe(false);
    expect(isReadOnly('past_due')).toBe(false);
    expect(isReadOnly(null)).toBe(false);
  });

  it('warns about a trial only in its last week', () => {
    expect(isTrialEndingSoon('trialing', 7)).toBe(true);
    expect(isTrialEndingSoon('trialing', 1)).toBe(true);
    expect(isTrialEndingSoon('trialing', 8)).toBe(false);
    expect(isTrialEndingSoon('active', 3)).toBe(false);
    expect(isTrialEndingSoon('trialing', null)).toBe(false);
  });

  it('measures usage against a limit and leaves an unlimited plan without a percentage', () => {
    expect(usagePercent(2, 8)).toBe(25);
    expect(usagePercent(8, 8)).toBe(100);
    expect(usagePercent(9, 8)).toBe(100);
    expect(usagePercent(3, null)).toBeNull();
    expect(usagePercent(3, 0)).toBeNull();
  });

  it('picks the price of the interval that is being sold', () => {
    const plan = { price_month_minor: 150000, price_year_minor: 1500000 };
    expect(planPriceMinor(plan, 'month')).toBe(150000);
    expect(planPriceMinor(plan, 'year')).toBe(1500000);
  });

  it('gives every stored state a tone, with expiry in red', () => {
    expect(statusTone('active')).toBe('emerald');
    expect(statusTone('trialing')).toBe('blue');
    expect(statusTone('past_due')).toBe('amber');
    expect(statusTone('expired')).toBe('rose');
    expect(statusTone('canceled')).toBe('rose');
    expect(statusTone('something-else')).toBe('slate');
  });
});

describe('subscription labels', () => {
  it('names the three plans and shows an unknown code as it came', () => {
    expect(planName('starter')).toBe('البداية');
    expect(planName('growth')).toBe('النمو');
    expect(planName('pro')).toBe('الاحترافي');
    expect(planName('gold')).toBe('gold');
    expect(planTagline('gold')).toBe('');
  });

  it('labels every status the database can return', () => {
    expect(statusLabel('trialing')).toBe('تجربة');
    expect(statusLabel('expired')).toBe('منتهي');
    expect(statusLabel('unknown')).toBe('unknown');
  });

  it('labels billing intervals and payment methods', () => {
    expect(intervalLabel('month')).toBe('شهري');
    expect(intervalLabel('year')).toBe('سنوي');
    expect(paymentMethodLabel('bank_transfer')).toBe('تحويل بنكي');
    expect(paymentMethodLabel(null)).toBe('—');
  });
});

describe('subscription guards', () => {
  it('accepts only the plan codes, intervals and methods the database stores', () => {
    expect(isPlanCode('growth')).toBe(true);
    expect(isPlanCode('gold')).toBe(false);
    expect(isBillingInterval('year')).toBe(true);
    expect(isBillingInterval('week')).toBe(false);
    expect(isPaymentMethod('cash')).toBe(true);
    expect(isPaymentMethod('cheque')).toBe(false);
  });
});
