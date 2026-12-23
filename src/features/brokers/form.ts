/**
 * What the broker dialog collects, turned into what the table stores.
 *
 * The dialog is plain state rather than a form library, so the one thing that used to go wrong
 * had nowhere to be caught: the phone field showed «مصر +20» while the payload carried the local
 * digits, and the database refused `01012345678` on `brokers_phone_check`. The conversion lives
 * here, next to the other field conversions, so the same rule is used by the save and by its test.
 */
import { parseEgpToMinor } from '../../lib/format';
import { isPhoneInput, phoneFromInput } from '../../lib/phone';
import type { BrokerInsert } from './types';

export interface BrokerFormValues {
  name: string;
  phone: string;
  email: string;
  company: string;
  commissionType: string;
  percent: string;
  amount: string;
  notes: string;
  isActive: boolean;
}

/** True for a field left empty and for any number the column will accept, so the field can say which. */
export function brokerPhoneValid(value: string): boolean {
  return isPhoneInput(value);
}

export function brokerPayload(values: BrokerFormValues): BrokerInsert {
  return {
    name: values.name.trim(),
    // The field shows the country and the person types the local digits; this is the one place
    // that turns what they typed into the `+20…` shape the column checks.
    phone: phoneFromInput(values.phone),
    email: values.email.trim() || null,
    company_name: values.company.trim() || null,
    commission_type: values.commissionType,
    commission_percent: values.commissionType === 'percent' ? Number(values.percent) || 0 : null,
    commission_amount_minor:
      values.commissionType === 'amount' ? parseEgpToMinor(values.amount) : null,
    notes: values.notes.trim() || null,
    is_active: values.isActive,
  };
}
