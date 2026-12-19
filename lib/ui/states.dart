import 'package:flutter/material.dart';

import '../core/errors.dart';
import '../core/strings.dart';
import '../core/theme.dart';

/// The four things a screen can be showing instead of its content.
class LoadingState extends StatelessWidget {
  const LoadingState({super.key});

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(
              width: 26,
              height: 26,
              child: CircularProgressIndicator(strokeWidth: 2.4),
            ),
            SizedBox(height: 14),
            Text(ArApp.loading, style: Txt.small),
          ],
        ),
      ),
    );
  }
}

class ErrorStateView extends StatelessWidget {
  const ErrorStateView({super.key, required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: const BoxDecoration(color: Palette.roseSoft, shape: BoxShape.circle),
              child: const Icon(Icons.error_outline_rounded, color: Palette.rose, size: 24),
            ),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center, style: Txt.body),
            if (onRetry != null) ...[
              const SizedBox(height: 14),
              OutlinedButton(
                onPressed: onRetry,
                style: OutlinedButton.styleFrom(minimumSize: const Size(140, 44)),
                child: const Text(ArErrors.retry),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class NoPermissionState extends StatelessWidget {
  const NoPermissionState({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: const BoxDecoration(color: Palette.slateSoft, shape: BoxShape.circle),
              child: const Icon(Icons.lock_outline_rounded, color: Palette.slate, size: 22),
            ),
            const SizedBox(height: 12),
            const Text(ArErrors.notPermitted, textAlign: TextAlign.center, style: Txt.body),
          ],
        ),
      ),
    );
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.message, this.action, this.icon = Icons.inbox_rounded});

  final String message;
  final Widget? action;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 36),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 34, color: Palette.mutedSoft),
            const SizedBox(height: 10),
            Text(message, textAlign: TextAlign.center, style: Txt.small),
            if (action != null) ...[const SizedBox(height: 14), action!],
          ],
        ),
      ),
    );
  }
}

/// One load, three outcomes: a spinner, the sentence for what went wrong, or the content.
/// Every screen uses this so a slow network, a refusal and an empty list look the same
/// everywhere and each one offers the same way out.
class AsyncSection<V> extends StatefulWidget {
  const AsyncSection({
    super.key,
    required this.load,
    required this.builder,
    this.loading,
    this.empty,
    this.isEmpty,
  });

  final Future<V> Function() load;
  final Widget Function(BuildContext context, V data, VoidCallback reload) builder;
  final Widget? loading;
  final Widget? empty;
  final bool Function(V data)? isEmpty;

  @override
  State<AsyncSection<V>> createState() => AsyncSectionState<V>();
}

class AsyncSectionState<V> extends State<AsyncSection<V>> {
  late Future<V> _future;

  @override
  void initState() {
    super.initState();
    _future = widget.load();
  }

  /// Ask the screen to fetch again, after a write or from a pull-to-refresh.
  void reload() {
    if (!mounted) return;
    setState(() {
      _future = widget.load();
    });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<V>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return widget.loading ?? const LoadingState();
        }
        if (snapshot.hasError) {
          final error = snapshot.error;
          if (isPermissionError(error)) return const NoPermissionState();
          return ErrorStateView(message: mapErrorToArabic(error), onRetry: reload);
        }
        final data = snapshot.data;
        if (data == null) return widget.empty ?? const EmptyState(message: ArErrors.genericLoad);
        if (widget.isEmpty?.call(data) ?? false) {
          return widget.empty ?? const EmptyState(message: ArCommon.noResults);
        }
        return widget.builder(context, data, reload);
      },
    );
  }
}

/// A write in flight: the button says so, and a refusal comes back as a sentence, not a crash.
Future<bool> runWrite(
  BuildContext context,
  Future<void> Function() action, {
  String? success,
}) async {
  final messenger = ScaffoldMessenger.of(context);
  try {
    await action();
    if (success != null) {
      messenger.showSnackBar(SnackBar(content: Text(success)));
    }
    return true;
  } catch (error) {
    messenger.showSnackBar(SnackBar(content: Text(mapErrorToArabic(error))));
    return false;
  }
}
