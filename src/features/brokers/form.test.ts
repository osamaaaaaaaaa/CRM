import { describe, expect, it } from 'vitest';
import { brokerPayload, brokerPhoneValid, type BrokerFormValues } from './form';

const BASE: BrokerFormValues = {
  name: '  أحمد سمير  ',
  phone: '',
  email: '',
  company: '',
  commissionType: 'percent',
  percent: '2.5',
  amount: '',
  notes: '',
  isActive: true,
};

describe('brokerPayload', () => {
  it('sends the local number the field shows in the shape the column stores', () => {
    const payload = brokerPayload({ ...BASE, phone: '01012345678' });
    expect(payload.phone).toBe('+201012345678');
  });

  it('keeps an international number as it was typed', () => {
    const payload = brokerPayload({ ...BASE, phone: '+971501234567' });
    expect(payload.phone).toBe('+971501234567');
  });

  it('sends null for a field left empty, never an empty string', () => {
    const payload = brokerPayload({ ...BASE, phone: '   ', email: '  ', company: '', notes: '' });
    expect(payload.phone).toBeNull();
    expect(payload.email).toBeNull();
    expect(payload.company_name).toBeNull();
    expect(payload.notes).toBeNull();
  });

  it('trims the name and carries the percent the person typed', () => {
    const payload = brokerPayload(BASE);
    expect(payload.name).toBe('أحمد سمير');
    expect(payload.commission_type).toBe('percent');
    expect(payload.commission_percent).toBe(2.5);
    expect(payload.commission_amount_minor).toBeNull();
  });

  it('carries a fixed amount in minor units and no percent', () => {
    const payload = brokerPayload({
      ...BASE,
      commissionType: 'amount',
      percent: '',
      amount: '1250.5',
    });
    expect(payload.commission_percent).toBeNull();
    expect(payload.commission_amount_minor).toBe(125050);
  });
});

describe('brokerPhoneValid', () => {
  it('accepts an empty field and the numbers the column accepts', () => {
    expect(brokerPhoneValid('')).toBe(true);
    expect(brokerPhoneValid('01012345678')).toBe(true);
    expect(brokerPhoneValid('+201012345678')).toBe(true);
  });

  it('refuses what the column would refuse, before the request is sent', () => {
    expect(brokerPhoneValid('123')).toBe(false);
    expect(brokerPhoneValid('0101234567890123')).toBe(false);
  });
});
