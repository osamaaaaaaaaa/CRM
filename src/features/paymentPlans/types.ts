import type { Database } from '../../types/database';

export type PaymentPlan = Database['public']['Tables']['payment_plans']['Row'];
export type Installment = Database['public']['Tables']['installments']['Row'];

export type PlanFrequency = 'monthly' | 'quarterly' | 'yearly';
export type InstallmentKind = 'down_payment' | 'installment';

/**
 * What the plan screen collects. The schedule itself is never part of it: the database builds
 * it from these numbers, and `schedule.ts` builds the same rows for the preview.
 */
export interface PaymentPlanInput {
  totalMinor: number;
  downPaymentMinor: number;
  installmentsCount: number;
  frequency: PlanFrequency;
  startDate: string;
  vatRateBp: number;
  notes: string | null;
}
