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

interface AuthErrorLike {
  code?: string;
  status?: number;
  message?: string;
  name?: string;
}

/**
 * The words for a sign-in or sign-up the auth server refused.
 *
 * `mapErrorToArabic` speaks Postgres and ends on the loading line, so every auth failure used to
 * land there: a wrong password told the owner the app had failed to load. A rejection and a
 * failure are different news and get different sentences here, one saying what to check and the
 * other asking to try again.
 */
export function mapAuthErrorToArabic(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return ar.auth.errors.generic;
  }

  const err = error as AuthErrorLike;
  const code = (err.code ?? '').toLowerCase();
  const msg = (err.message ?? '').toLowerCase();
  const status = typeof err.status === 'number' ? err.status : undefined;

  // Nothing reached the auth server, or the request never left the browser. Only a status the
  // auth client actually sent counts: an absent status is not a network failure.
  if (
    err.name === 'AuthRetryableFetchError' ||
    status === 0 ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed')
  ) {
    return ar.auth.errors.unreachable;
  }

  if (
    code === 'invalid_credentials' ||
    msg.includes('invalid login credentials') ||
    msg.includes('invalid credentials')
  ) {
    return ar.auth.errors.wrongCredentials;
  }

  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return ar.auth.errors.emailNotConfirmed;
  }

  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    msg.includes('already registered') ||
    msg.includes('already been registered')
  ) {
    return ar.auth.errors.emailTaken;
  }

  if (
    code === 'weak_password' ||
    msg.includes('weak password') ||
    msg.includes('password should be at least')
  ) {
    return ar.auth.errors.weakPassword;
  }

  if (
    code === 'email_address_invalid' ||
    code === 'validation_failed' ||
    msg.includes('invalid email') ||
    msg.includes('unable to validate email')
  ) {
    return ar.auth.errors.badEmail;
  }

  if (
    code === 'over_request_rate_limit' ||
    code === 'over_email_send_rate_limit' ||
    status === 429
  ) {
    return ar.auth.errors.tooManyTries;
  }

  if (
    code === 'signup_disabled' ||
    code === 'email_provider_disabled' ||
    code === 'provider_disabled'
  ) {
    return ar.auth.errors.signUpClosed;
  }

  if (code === 'user_banned') {
    return ar.auth.errors.accountStopped;
  }

  if (
    code === 'session_expired' ||
    code === 'session_not_found' ||
    code === 'refresh_token_not_found'
  ) {
    return ar.auth.errors.sessionOver;
  }

  return ar.auth.errors.generic;
}
