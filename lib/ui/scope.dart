import 'package:flutter/material.dart';

import '../data/api.dart';
import '../data/models.dart';

/// What every screen needs from the session: the backend, who is signed in, the company, and
/// whether this person may write. Screens ask this instead of reaching for a global.
class AppScope extends InheritedWidget {
  const AppScope({
    super.key,
    required this.api,
    required this.session,
    required this.tenant,
    required this.onSignedOut,
    required this.onRefreshTenant,
    required super.child,
  });

  final CrmApi api;
  final AppSession session;
  final Tenant? tenant;
  final Future<void> Function() onSignedOut;
  final Future<void> Function() onRefreshTenant;

  bool get canWrite => session.canWrite;
  bool get canManage => session.canManage;

  /// A module the company has turned on. A company with no list yet is not locked out.
  bool moduleEnabled(String key) {
    final modules = tenant?.enabledModules ?? const <String>[];
    return modules.isEmpty || modules.contains(key);
  }

  /// Reads the scope and rebuilds when it changes: what a `build` method uses.
  static AppScope of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope is missing above this screen');
    return scope!;
  }

  /// Reads the scope without subscribing: what a load started from `initState` uses.
  static AppScope read(BuildContext context) {
    final scope = context.getInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope is missing above this screen');
    return scope!;
  }

  @override
  bool updateShouldNotify(AppScope oldWidget) =>
      session != oldWidget.session || tenant?.id != oldWidget.tenant?.id || api != oldWidget.api;
}

/// Starts a screen's first load once the widget is in the tree.
///
/// A screen reads the scope for its backend, and the scope is an inherited widget: it can only
/// be read from `didChangeDependencies`, not from `initState`. This mixin keeps that rule in
/// one place instead of a flag in every screen.
mixin ScopeLoader<T extends StatefulWidget> on State<T> {
  bool _scopeReady = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_scopeReady) return;
    _scopeReady = true;
    onScopeReady();
  }

  /// Called once, when the screen can first read the scope.
  void onScopeReady();
}
