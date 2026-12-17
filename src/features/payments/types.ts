import type { Database } from '../../types/database';

export type InvoicePayment = Database['public']['Tables']['invoice_payments']['Row'];

/** How the money arrived. The database accepts exactly these. */
export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'card' | 'wallet' | 'other';

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'cash',
  'bank_transfer',
  'cheque',
  'card',
  'wallet',
  'other',
];

/** What the receipt dialog collects. Who recorded it and the tenant are the database's. */
export interface PaymentInput {
  invoice_id: string;
  amount_minor: number;
  method: PaymentMethod;
  paid_on: string;
  reference: string | null;
  note: string | null;
}
