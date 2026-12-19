import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

/// Opening something outside the app: the dialler, WhatsApp, the mail client.
///
/// The phone decides whether it can; the app only says it cannot when the platform refuses.
Future<bool> openExternal(String? url) async {
  if (url == null || url.isEmpty) return false;
  final uri = Uri.tryParse(url);
  if (uri == null) return false;
  try {
    return await launchUrl(uri, mode: LaunchMode.externalApplication);
  } catch (_) {
    return false;
  }
}

/// The words for "this record has no number to call", shown when the action cannot run.
void showMissingContact(BuildContext context, String message) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
}
