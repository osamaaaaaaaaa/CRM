import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/theme.dart';
import 'data/api.dart';
import 'data/models.dart';
import 'screens/login_screen.dart';
import 'screens/shell.dart';
import 'ui/scope.dart';
import 'ui/splash.dart';

/// The root: one theme, one direction, and the gate between the sign-in screen and the app.
///
/// The session is read once at start. The claims in its token say which company the person
/// belongs to and what they may do; the company itself is read from the database, because the
/// phone shows its name and its modules in the shell.
class RawafedApp extends StatefulWidget {
  const RawafedApp({super.key, required this.api, this.initialSession});

  final CrmApi api;

  /// A session the caller already holds, which is what the tests use.
  final AppSession? initialSession;

  @override
  State<RawafedApp> createState() => _RawafedAppState();
}

class _RawafedAppState extends State<RawafedApp> {
  AppSession? _session;
  Tenant? _tenant;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    if (widget.initialSession != null) {
      _session = widget.initialSession;
      _loading = false;
      _loadTenant();
    } else {
      _restore();
    }
  }

  Future<void> _restore() async {
    AppSession? session;
    try {
      session = await widget.api.currentSession();
    } catch (_) {
      session = null;
    }
    if (!mounted) return;
    setState(() {
      _session = session;
      _loading = false;
    });
    if (session != null) await _loadTenant();
  }

  Future<void> _loadTenant() async {
    try {
      final tenant = await widget.api.activeTenant();
      if (!mounted) return;
      setState(() { _tenant = tenant; });
    } catch (_) {
      // A tenant that cannot be read is not a reason to sign the person out: the screens will
      // say what went wrong when they load their own data.
    }
  }

  Future<void> _signedIn(AppSession session) async {
    setState(() {
      _session = session;
      _tenant = null;
    });
    await _loadTenant();
  }

  Future<void> _signedOut() async {
    await widget.api.signOut();
    if (!mounted) return;
    setState(() {
      _session = null;
      _tenant = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return _app(const SplashScreen());
    if (_session == null) {
      return _app(LoginScreen(api: widget.api, onSignedIn: _signedIn));
    }
    // The scope sits above the app, not inside its home, so a sheet opened on top of a
    // screen still finds the backend and the signed-in person.
    return AppScope(
      api: widget.api,
      session: _session!,
      tenant: _tenant,
      onSignedOut: _signedOut,
      onRefreshTenant: _loadTenant,
      child: _app(const AppShell()),
    );
  }

  Widget _app(Widget home) {
    return MaterialApp(
      title: '\u0631\u064e\u0648\u0627\u0641\u062f',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      locale: const Locale('ar', 'EG'),
      supportedLocales: const [Locale('ar', 'EG'), Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      builder: (context, child) => Directionality(
        textDirection: TextDirection.rtl,
        child: child ?? const SizedBox.shrink(),
      ),
      home: home,
    );
  }
}
