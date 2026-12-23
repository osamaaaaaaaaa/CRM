import { describe, expect, it } from 'vitest';
import { brokerCommissionDefaults } from './commission';
import type { Broker } from './types';

function broker(patch: Partial<Broker>): Broker {
  return {
    commission_amount_minor: null,
    commission_percent: null,
    commission_type: 'percent',
    company_name: null,
    created_at: '2026-12-23T00:00:00+02:00',
    created_by: 'user-1',
    email: null,
    id: 'broker-1',
    is_active: true,
    name: 'Broker One',
    notes: null,
    phone: null,
    tenant_id: 'tenant-1',
    updated_at: '2026-12-23T00:00:00+02:00',
    ...patch,
  };
}

describe('brokerCommissionDefaults', () => {
  it('fills the percentage field for a broker paid a percentage', () => {
    const defaults = brokerCommissionDefaults(
      broker({ commission_type: 'percent', commission_percent: 2.5 })
    );
    expect(defaults).toEqual({ type: 'percent', percent: '2.5', amountEgp: '' });
  });

  it('fills the amount field, in pounds, for a broker paid a fixed amount', () => {
    const defaults = brokerCommissionDefaults(
      broker({ commission_type: 'amount', commission_amount_minor: 625000 })
    );
    expect(defaults).toEqual({ type: 'amount', percent: '', amountEgp: '6250' });
  });

  it('leaves both fields empty when the broker has no default', () => {
    expect(brokerCommissionDefaults(broker({ commission_type: 'percent' }))).toEqual({
      type: 'percent',
      percent: '',
      amountEgp: '',
    });
  });

  it('reads a missing broker as no default rather than as an amount', () => {
    expect(brokerCommissionDefaults(undefined)).toEqual({
      type: 'percent',
      percent: '',
      amountEgp: '',
    });
  });

  it('does not read the amount as a percentage when the broker is paid an amount', () => {
    const defaults = brokerCommissionDefaults(
      broker({
        commission_type: 'amount',
        commission_percent: 2.5,
        commission_amount_minor: 625000,
      })
    );
    expect(defaults.percent).toBe('');
    expect(defaults.amountEgp).toBe('6250');
  });
});
