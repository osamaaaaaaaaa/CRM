import 'dart:async';
import 'dart:io' show SocketException;

import 'package:supabase_flutter/supabase_flutter.dart';

import 'strings.dart';

/// What went wrong, in the product's own words.
///
/// The database refuses a write for its own reasons and answers with a Postgres code or a
/// message the migrations raise on purpose. Each of those has a sentence somebody can act on,
/// and the fallback is the one the web app ends on, so a refusal never reads as a broken screen.
class Err {
  const Err({this.code = '', this.message = '', this.status});

  final String code;
  final String message;
  final int? status;

  static Err of(Object? error) {
    if (error == null) return const Err();
    if (error is PostgrestException) {
      return Err(code: error.code ?? '', message: error.message, status: null);
    }
    if (error is AuthRetryableFetchException) {
      // The auth client raises this when the request never got an answer at all: the phone
      // could not reach the server. It carries no HTTP status because nothing came back.
      return Err(code: 'network', message: error.message, status: null);
    }
    if (error is AuthException) {
      return Err(code: error.code ?? '', message: error.message, status: error.statusCode == null ? null : int.tryParse(error.statusCode!));
    }
    if (error is StorageException) {
      return Err(code: error.statusCode ?? '', message: error.message);
    }
    if (error is Map) {
      return Err(
        code: (error['code'] ?? '').toString(),
        message: (error['message'] ?? '').toString(),
        status: int.tryParse((error['status'] ?? '').toString()),
      );
    }
    final text = error.toString();
    // A raw exception text is not a sentence to show; only its marker words are used below.
    return Err(message: text, code: text.contains('AuthRetryableFetch') ? 'network' : '');
  }
}

bool isPermissionError(Object? error) {
  final err = Err.of(error);
  return err.code == '42501' || err.status == 403;
}

String mapErrorToArabic(Object? error) {
  final err = Err.of(error);
  final code = err.code;
  final msg = err.message;

  if (msg.contains('plan_limit_users')) return ArErrors.planLimitUsers;
  if (msg.contains('plan_limit_leads')) return ArErrors.planLimitLeads;
  if (msg.contains('subscription_inactive') || code == '53401') {
    return ArErrors.subscriptionReadOnly;
  }
  if (msg.contains('unknown_plan')) return ArErrors.unknownPlan;
  if (code == '42883' || msg.contains('Could not find the function') || msg.contains('schema cache')) {
    return ArErrors.migrationMissing;
  }
  if (msg.contains('subscription_not_found')) return ArErrors.subscriptionNotFound;
  if (msg.contains('display_name_too_long')) return ArErrors.displayNameTooLong;
  if (msg.contains('member_not_found')) return ArErrors.memberNotFound;

  if (msg.contains('invoice_lines_locked_when_issued')) return ArInvoices.linesLockedWhenIssued;
  if (msg.contains('quotation_already_converted')) return ArQuotations.errorAlreadyConverted;
  if (msg.contains('quotation_needs_deal')) return ArQuotations.errorNeedsDeal;
  if (msg.contains('quotation_rejected')) return ArQuotations.errorRejected;
  if (msg.contains('quotation_has_no_lines')) return ArQuotations.errorNoLines;
  if (msg.contains('quotation_not_accepted')) return ArQuotations.errorNotAccepted;
  if (msg.contains('quotation_not_found')) return ArQuotations.notFound;

  // The invoice chain and its receipts. Each refusal has its own sentence, because the fix a
  // person has to make differs: send the draft, remove the payments, pick a due date.
  if (msg.contains('invoice_is_draft')) return ArInvoicesErrors.draftNotPayable;
  if (msg.contains('invoice_is_void') || msg.contains('invoice_already_void')) {
    return ArInvoicesErrors.voidNotPayable;
  }
  if (msg.contains('payment_exceeds_invoice')) return ArInvoicesErrors.overPayment;
  if (msg.contains('invoice_has_payments')) return ArInvoicesErrors.hasPayments;
  if (msg.contains('void_reason_required')) return ArInvoicesErrors.voidReason;
  if (msg.contains('invoice_needs_lines')) return ArInvoicesErrors.needsLines;
  if (msg.contains('invoice_due_date_required')) return ArInvoicesErrors.dueDate;
  if (msg.contains('invoice_must_start_as_draft')) return ArInvoicesErrors.mustStartDraft;
  if (msg.contains('invoice_paid_needs_payments')) return ArInvoicesErrors.paidFromPayments;
  if (msg.contains('invoice_delete_not_allowed')) return ArInvoicesErrors.noDelete;

  if (msg.contains('user_not_found') || code == 'P0002') return ArErrors.userNotFound;
  if (msg.contains('already_in_tenant')) return ArErrors.alreadyInTenant;
  if (msg.contains('unknown_business_type') || code == '22023') {
    return ArErrors.unknownBusinessType;
  }
  if (code == '23503') return ArErrors.stageInUse;
  if (code == '23505') return ArErrors.duplicate;
  if (code == '42501' || msg.contains('not_allowed')) return ArErrors.notPermitted;
  if (code == '28000' || msg.contains('not_authenticated') || msg.contains('no_tenant')) {
    return ArErrors.sessionExpired;
  }
  return ArErrors.genericLoad;
}

/// The words for a sign-in the auth server refused. A rejection and a failure are different
/// news: one says what to check, the other asks to try again.
String mapAuthErrorToArabic(Object? error) {
  final err = Err.of(error);
  final code = err.code.toLowerCase();
  final msg = err.message.toLowerCase();
  final status = err.status;

  // Nothing came back from the server. The type is the reliable signal: the auth client wraps
  // a request that never got an answer in AuthRetryableFetchException, and a dead socket or a
  // timeout arrives as itself. The text tests after it are the fallback for an error that has
  // already been flattened to a string, and they name the class without its suffix so a rename
  // between client versions does not quietly turn a dead connection into a generic apology.
  if (error is AuthRetryableFetchException ||
      error is SocketException ||
      error is TimeoutException ||
      code == 'network' ||
      msg.contains('authretryablefetch') ||
      status == 0 ||
      msg.contains('failed to fetch') ||
      msg.contains('network request failed') ||
      msg.contains('socketexception') ||
      msg.contains('connection refused') ||
      msg.contains('connection reset') ||
      msg.contains('failed host lookup') ||
      msg.contains('timed out') ||
      msg.contains('handshake exception')) {
    return ArAuthErrors.unreachable;
  }
  if (code == 'invalid_credentials' ||
      msg.contains('invalid login credentials') ||
      msg.contains('invalid credentials')) {
    return ArAuthErrors.wrongCredentials;
  }
  if (code == 'email_not_confirmed' || msg.contains('email not confirmed')) {
    return ArAuthErrors.emailNotConfirmed;
  }
  if (code == 'user_already_exists' || code == 'email_exists' || msg.contains('already registered')) {
    return ArAuthErrors.emailTaken;
  }
  if (code == 'weak_password' || msg.contains('weak password') || msg.contains('password should be at least')) {
    return ArAuthErrors.weakPassword;
  }
  if (code == 'email_address_invalid' || code == 'validation_failed' || msg.contains('invalid email') || msg.contains('unable to validate email')) {
    return ArAuthErrors.badEmail;
  }
  if (code == 'over_request_rate_limit' || code == 'over_email_send_rate_limit' || status == 429) {
    return ArAuthErrors.tooManyTries;
  }
  if (code == 'signup_disabled' || code == 'email_provider_disabled' || code == 'provider_disabled') {
    return ArAuthErrors.signUpClosed;
  }
  if (code == 'user_banned') return ArAuthErrors.accountStopped;
  if (code == 'session_expired' || code == 'session_not_found' || code == 'refresh_token_not_found') {
    return ArAuthErrors.sessionOver;
  }
  return ArAuthErrors.generic;
}
