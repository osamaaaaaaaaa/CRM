import { ar } from '../i18n/ar';

interface DatabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  status?: number;
}

/**
 * What the person was doing when the request failed.
 *
 * A load that fails says the page could not be loaded. A save that fails says the save was
 * refused and what to change; it never tells someone the page failed to load while they are
 * looking at a form they just filled. Every caller in a save path passes `'save'`.
 */
export type ErrorContext = 'load' | 'save';

export function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as DatabaseErrorLike;
  return err.code === '42501' || err.status === 403;
}

/**
 * The message the database raised, in the words it was written in, mapped to the sentence the
 * person reads. The table is ordered: a specific message comes before the generic one it
 * contains, and `not_allowed` / `not_found` sit at the end so they only catch what is left.
 *
 * This is the whole point of the list: a refusal that says «حصلت مشكلة في التحميل» reads like a
 * broken button, and the person presses it again instead of fixing the field the database named.
 */
const CAUSE_RULES: Array<[string, string]> = [
  // Copy that already lives in a feature section, keyed by the message that raises it.
  ['plan_limit_users', ar.errors.planLimitUsers],
  ['plan_limit_leads', ar.errors.planLimitLeads],
  ['subscription_inactive', ar.errors.subscriptionReadOnly],
  ['unknown_plan', ar.errors.unknownPlan],
  ['unknown_business_type', ar.errors.unknownBusinessType],
  ['not_platform_admin', ar.errors.notPlatformAdmin],
  ['display_name_too_long', ar.errors.displayNameTooLong],
  ['member_not_found', ar.errors.memberNotFound],
  ['user_not_found', ar.errors.userNotFound],
  ['already_in_tenant', ar.errors.alreadyInTenant],
  ['payment_plan_exists', ar.paymentPlans.errors.exists],
  ['payment_plan_invoices_issued', ar.paymentPlans.errors.locked],
  ['payment_plan_not_found', ar.paymentPlans.errors.planMissing],
  ['payment_plan_installments_too_small', ar.paymentPlans.errors.tooSmall],
  ['payment_plan_invalid_total', ar.paymentPlans.errors.invalidTotal],
  ['payment_plan_invalid_down_payment', ar.paymentPlans.errors.invalidDownPayment],
  ['payment_plan_invalid_count', ar.paymentPlans.errors.invalidCount],
  ['payment_plan_invalid_frequency', ar.paymentPlans.errors.invalidFrequency],
  ['payment_plan_invalid_start', ar.paymentPlans.errors.invalidStart],
  ['payment_plan_invalid_vat', ar.paymentPlans.errors.invalidVat],
  ['purchase_order_already_received', ar.purchaseOrders.errors.alreadyReceived],
  ['purchase_order_not_approved', ar.purchaseOrders.errors.notApproved],
  ['purchase_order_is_closed', ar.purchaseOrders.errors.closed],
  ['purchase_order_received_is_immutable', ar.purchaseOrders.errors.closed],
  ['purchase_order_lines_locked', ar.purchaseOrders.errors.linesLocked],
  ['purchase_order_not_found', ar.purchaseOrders.notFound],
  ['invoice_lines_locked_when_issued', ar.invoices.linesLockedWhenIssued],
  ['invoice_is_draft', ar.invoices.errors.draftNotPayable],
  ['invoice_is_void', ar.invoices.errors.voidNotPayable],
  ['invoice_already_void', ar.invoices.errors.voidNotPayable],
  ['payment_exceeds_invoice', ar.invoices.errors.overPayment],
  ['invoice_has_payments', ar.invoices.errors.hasPayments],
  ['void_reason_required', ar.invoices.errors.voidReason],
  ['invoice_needs_lines', ar.invoices.errors.needsLines],
  ['invoice_due_date_required', ar.invoices.errors.dueDate],
  ['invoice_must_start_as_draft', ar.invoices.errors.mustStartDraft],
  ['invoice_paid_needs_payments', ar.invoices.errors.paidFromPayments],
  ['invoice_delete_not_allowed', ar.invoices.errors.noDelete],
  ['quotation_already_converted', ar.quotations.errorAlreadyConverted],
  ['quotation_needs_deal', ar.quotations.errorNeedsDeal],
  ['quotation_rejected', ar.quotations.errorRejected],
  ['quotation_has_no_lines', ar.quotations.errorNoLines],
  ['quotation_not_accepted', ar.quotations.errorNotAccepted],
  ['quotation_not_found', ar.quotations.notFound],
  ['stock_adjustment_needs_reason', ar.inventory.errors.invalidReason],
  ['stock_movement_is_immutable', ar.inventory.errors.inUse],
  ['stock_receipt_needs_order', ar.inventory.errors.inUse],
  ['stock_movement_needs_invoice', ar.inventory.errors.inUse],

  // The rest of the messages the migrations raise, with their own sentence.
  ...Object.entries(ar.errors.causes).map(([fragment, copy]): [string, string] => [fragment, copy]),

  // Nothing specific matched: the two generic refusals.
  ['not_found', ar.errors.notFoundRecord],
  ['not_allowed', ar.errors.notPermitted],
];

function causeFor(message: string): string | null {
  const msg = message.toLowerCase();
  for (const [fragment, copy] of CAUSE_RULES) {
    if (msg.includes(fragment)) return copy;
  }
  return null;
}

export function mapErrorToArabic(error: unknown, context: ErrorContext = 'load'): string {
  const fallback = context === 'save' ? ar.errors.refusedSave : ar.errors.genericLoad;

  if (!error || typeof error !== 'object') {
    return fallback;
  }

  const err = error as DatabaseErrorLike;
  const code = err.code ?? '';
  const msg = err.message ?? '';
  const text = `${msg} ${err.details ?? ''}`.toLowerCase();

  if (code === '42P17') {
    console.error('RLS policy recursion detected (42P17):', err);
    return ar.errors.genericLoad;
  }

  // The request never reached the database: that is the connection, not a refusal.
  if (
    code === '' &&
    (text.includes('failed to fetch') ||
      text.includes('fetch failed') ||
      text.includes('networkerror') ||
      text.includes('network request failed') ||
      text.includes('load failed'))
  ) {
    return ar.errors.network;
  }

  const cause = causeFor(msg);
  if (cause) return cause;

  // A function or a column the database does not have yet: the project is running a build
  // that is newer than its schema.
  if (
    code === '42883' ||
    text.includes('could not find the function') ||
    text.includes('schema cache')
  ) {
    return ar.errors.migrationMissing;
  }

  if (code === 'PGRST116' || err.status === 406) {
    return ar.errors.notFoundRecord;
  }

  if (code === 'PGRST301' || text.includes('jwt expired')) {
    return ar.errors.sessionExpired;
  }

  if (code === '23503') {
    // A delete the deals still point at is the stage case; anything else is a missing or
    // still-used record, and says so instead of talking about sales stages.
    if (text.includes('deal_stages')) return ar.errors.stageInUse;
    return ar.errors.linkedRecord;
  }

  if (code === '23514') {
    return ar.errors.checkRefused;
  }

  if (code === '22023' || code === '22007' || code === '22P02') {
    return ar.errors.invalidValue;
  }

  if (code === '22001') {
    return ar.errors.textTooLong;
  }

  if (code === '53400') {
    return ar.errors.planLimitReached;
  }

  if (code === '53401') {
    return ar.errors.subscriptionReadOnly;
  }

  if (code === '23505') {
    return ar.errors.duplicate;
  }

  if (
    code === '42501' ||
    text.includes('permission denied') ||
    text.includes('row-level security')
  ) {
    return ar.errors.notPermitted;
  }

  if (code === '28000' || code === 'P0002') {
    return code === 'P0002' ? ar.errors.notFoundRecord : ar.errors.sessionExpired;
  }

  return fallback;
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
