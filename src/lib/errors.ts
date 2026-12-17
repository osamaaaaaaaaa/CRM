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

  if (msg.includes('plan_limit_users')) {
    return ar.errors.planLimitUsers;
  }

  if (msg.includes('plan_limit_leads')) {
    return ar.errors.planLimitLeads;
  }

  if (msg.includes('subscription_inactive') || code === '53401') {
    return ar.errors.subscriptionReadOnly;
  }

  if (msg.includes('unknown_plan')) {
    return ar.errors.unknownPlan;
  }

  // A function or a column the database does not have yet: the project is running a build
  // that is newer than its schema.
  if (
    code === '42883' ||
    msg.includes('Could not find the function') ||
    msg.includes('schema cache')
  ) {
    return ar.errors.migrationMissing;
  }

  if (msg.includes('subscription_not_found')) {
    return ar.errors.subscriptionNotFound;
  }

  if (msg.includes('not_platform_admin')) {
    return ar.errors.notPlatformAdmin;
  }

  if (msg.includes('display_name_too_long')) {
    return ar.errors.displayNameTooLong;
  }

  if (msg.includes('member_not_found')) {
    return ar.errors.memberNotFound;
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

  if (msg.includes('purchase_order_already_received')) {
    return ar.purchaseOrders.errors.alreadyReceived;
  }

  if (msg.includes('purchase_order_not_approved')) {
    return ar.purchaseOrders.errors.notApproved;
  }

  if (
    msg.includes('purchase_order_is_closed') ||
    msg.includes('purchase_order_received_is_immutable')
  ) {
    return ar.purchaseOrders.errors.closed;
  }

  if (msg.includes('purchase_order_lines_locked')) {
    return ar.purchaseOrders.errors.linesLocked;
  }

  if (msg.includes('purchase_order_not_found')) {
    return ar.purchaseOrders.notFound;
  }

  if (msg.includes('invoice_lines_locked_when_issued')) {
    return ar.invoices.linesLockedWhenIssued;
  }

  if (msg.includes('stock_adjustment_needs_reason')) {
    return ar.inventory.errors.invalidReason;
  }

  if (
    msg.includes('stock_movement_is_immutable') ||
    msg.includes('stock_item_not_found') ||
    msg.includes('stock_receipt_needs_order') ||
    msg.includes('stock_movement_needs_invoice')
  ) {
    return ar.inventory.errors.inUse;
  }

  if (msg.includes('quotation_already_converted')) {
    return ar.quotations.errorAlreadyConverted;
  }

  if (msg.includes('quotation_needs_deal')) {
    return ar.quotations.errorNeedsDeal;
  }

  if (msg.includes('quotation_rejected')) {
    return ar.quotations.errorRejected;
  }

  if (msg.includes('quotation_has_no_lines')) {
    return ar.quotations.errorNoLines;
  }

  // The invoice chain and its receipts. Each refusal has its own sentence, because the fix a
  // user has to make differs: send the draft, remove the payments, pick a due date.
  if (msg.includes('invoice_is_draft')) {
    return ar.invoices.errors.draftNotPayable;
  }

  if (msg.includes('invoice_is_void') || msg.includes('invoice_already_void')) {
    return ar.invoices.errors.voidNotPayable;
  }

  if (msg.includes('payment_exceeds_invoice')) {
    return ar.invoices.errors.overPayment;
  }

  if (msg.includes('invoice_has_payments')) {
    return ar.invoices.errors.hasPayments;
  }

  if (msg.includes('void_reason_required')) {
    return ar.invoices.errors.voidReason;
  }

  if (msg.includes('invoice_needs_lines')) {
    return ar.invoices.errors.needsLines;
  }

  if (msg.includes('invoice_due_date_required')) {
    return ar.invoices.errors.dueDate;
  }

  if (msg.includes('invoice_must_start_as_draft')) {
    return ar.invoices.errors.mustStartDraft;
  }

  if (msg.includes('invoice_paid_needs_payments')) {
    return ar.invoices.errors.paidFromPayments;
  }

  if (msg.includes('invoice_delete_not_allowed')) {
    return ar.invoices.errors.noDelete;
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

  if (msg.includes('unknown_business_type') || code === '22023') {
    return ar.errors.unknownBusinessType;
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
