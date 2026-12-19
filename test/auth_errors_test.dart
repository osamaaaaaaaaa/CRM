import 'dart:async';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:rawafed_crm/core/errors.dart';
import 'package:rawafed_crm/core/strings.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Two different pieces of news must never wear the same sentence: a refusal from the auth
/// server (the password is wrong, the address is unconfirmed) and a phone that could not reach
/// the server at all. The first asks the person to check what they typed; the second asks them
/// to check the connection. Saying the connection is down when the password was wrong sends
/// them to the wrong fix, and that is the bug this file pins down.
void main() {
  group('a rejected sign-in', () {
    test('a wrong password says the password is wrong', () {
      final error = AuthApiException(
        'Invalid login credentials',
        statusCode: '400',
        code: 'invalid_credentials',
      );
      expect(mapAuthErrorToArabic(error), ArAuthErrors.wrongCredentials);
    });

    test('a wrong password from a bare AuthException is still a rejection', () {
      const error = AuthException('Invalid login credentials', code: 'invalid_credentials');
      expect(mapAuthErrorToArabic(error), ArAuthErrors.wrongCredentials);
    });

    test('an unconfirmed address is not a connection problem', () {
      const error = AuthException('Email not confirmed', code: 'email_not_confirmed');
      expect(mapAuthErrorToArabic(error), ArAuthErrors.emailNotConfirmed);
    });

    test('too many attempts is not a connection problem', () {
      final error = AuthApiException('Too many requests', statusCode: '429', code: 'over_request_rate_limit');
      expect(mapAuthErrorToArabic(error), ArAuthErrors.tooManyTries);
    });
  });

  group('a phone that never reached the server', () {
    test('a request that got no answer is the connection', () {
      final error = AuthRetryableFetchException(message: 'Connection reset by peer');
      expect(mapAuthErrorToArabic(error), ArAuthErrors.unreachable);
    });

    test('a dead socket is the connection', () {
      expect(
        mapAuthErrorToArabic(const SocketException('Failed host lookup: fgrckbfvpztxfjlycdwi.supabase.co')),
        ArAuthErrors.unreachable,
      );
    });

    test('a timeout is the connection', () {
      expect(mapAuthErrorToArabic(TimeoutException('no answer')), ArAuthErrors.unreachable);
    });

    test('the wrapper the client uses for a failed fetch is the connection', () {
      final error = AuthRetryableFetchException(message: 'ClientException: Failed to fetch');
      expect(mapAuthErrorToArabic(error), ArAuthErrors.unreachable);
    });
  });

  test('the offline sentence is never the answer to a refusal', () {
    final refusals = <Object>[
      const AuthException('Invalid login credentials', code: 'invalid_credentials'),
      const AuthException('Email not confirmed', code: 'email_not_confirmed'),
      AuthApiException('Too many requests', statusCode: '429', code: 'over_request_rate_limit'),
      const AuthException('Signups not allowed for this instance', code: 'signup_disabled'),
      const AuthException('User is banned', code: 'user_banned'),
    ];
    for (final error in refusals) {
      expect(mapAuthErrorToArabic(error), isNot(ArAuthErrors.unreachable));
    }
  });
}
