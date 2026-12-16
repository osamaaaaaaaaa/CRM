import { ar } from '../i18n/ar';

interface DatabaseErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

export function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as DatabaseErrorLike;
  return err.code === '42501' || err.status === 403;
}

export function mapErrorToArabic(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return ar.errors.genericLoad;
  }

  const err = error as DatabaseErrorLike;
  const code = err.code ?? '';
  const msg = err.message ?? '';

  if (code === '42P17') {
    console.error('RLS policy recursion detected (42P17):', err);
    return ar.errors.genericLoad;
  }

  if (msg.includes('payment_plan_exists')) {
    return ar.paymentPlans.errors.exists;
  }

  if (msg.includes('payment_plan_invoices_issued')) {
    return ar.paymentPlans.errors.locked;
  }

  if (msg.includes('payment_plan_not_found')) {
    return ar.paymentPlans.errors.planMissing;
  }

  if (msg.includes('payment_plan_installments_too_small')) {
    return ar.paymentPlans.errors.tooSmall;
  }

  if (msg.includes('payment_plan_invalid_total')) {
    return ar.paymentPlans.errors.invalidTotal;
  }

  if (msg.includes('payment_plan_invalid_down_payment')) {
    return ar.paymentPlans.errors.invalidDownPayment;
  }

  if (msg.includes('payment_plan_invalid_count')) {
    return ar.paymentPlans.errors.invalidCount;
  }

  if (msg.includes('payment_plan_invalid_frequency')) {
    return ar.paymentPlans.errors.invalidFrequency;
  }

  if (msg.includes('payment_plan_invalid_start')) {
    return ar.paymentPlans.errors.invalidStart;
  }

  if (msg.includes('payment_plan_invalid_vat')) {
    return ar.paymentPlans.errors.invalidVat;
  }

  if (msg.includes('quotation_already_converted')) {
    return ar.quotations.errorAlreadyConverted;
  }

  if (msg.includes('quotation_not_accepted')) {
    return ar.quotations.errorNotAccepted;
  }

  if (msg.includes('quotation_not_found')) {
    return ar.quotations.notFound;
  }

  if (msg.includes('user_not_found') || code === 'P0002') {
    return ar.errors.userNotFound;
  }

  if (msg.includes('already_in_tenant')) {
    return ar.errors.alreadyInTenant;
  }

  if (code === '23503') {
    return ar.errors.stageInUse;
  }

  if (code === '23505') {
    return ar.errors.duplicate;
  }

  if (code === '42501' || msg.includes('not_allowed')) {
    return ar.errors.notPermitted;
  }

  if (code === '28000' || msg.includes('not_authenticated') || msg.includes('no_tenant')) {
    return ar.errors.sessionExpired;
  }

  return ar.errors.genericLoad;
}
