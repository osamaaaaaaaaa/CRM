import 'package:flutter/material.dart';

import '../core/errors.dart';
import '../core/strings.dart';
import '../core/theme.dart';
import '../data/api.dart';
import '../data/models.dart';
import '../ui/fields.dart';

/// Signing in, on a phone: the mark, the two fields, and the sentence for whatever the auth
/// server said when it refused. A wrong password and a dead connection are different news and
/// get different sentences, so nobody is told the app is broken when they mistyped.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.api, required this.onSignedIn});

  final CrmApi api;
  final Future<void> Function(AppSession session) onSignedIn;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  String? _error;
  bool _busy = false;
  bool _obscure = true;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    setState(() { _error = null; });
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() { _busy = true; });
    try {
      final session = await widget.api.signIn(_email.text, _password.text);
      await widget.onSignedIn(session);
    } catch (error) {
      if (!mounted) return;
      setState(() { _error = mapAuthErrorToArabic(error); });
    } finally {
      if (mounted) setState(() { _busy = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Palette.page,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Center(
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(18),
                        child: Image.asset('assets/images/logo.png', width: 68, height: 68),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(ArApp.title, style: Txt.h1.copyWith(fontSize: 24), textAlign: TextAlign.center),
                    const SizedBox(height: 3),
                    Text(ArApp.subtitle, style: Txt.small, textAlign: TextAlign.center),
                    const SizedBox(height: 22),
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: Palette.card,
                        borderRadius: BorderRadius.circular(Radii.card),
                        border: Border.all(color: Palette.border),
                        boxShadow: const [
                          BoxShadow(color: Color(0x0A0F172A), blurRadius: 12, offset: Offset(0, 3)),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(ArAuth.signInTitle, style: Txt.h2),
                          const SizedBox(height: 14),
                          AppTextField(
                            fieldKey: const Key('login_email'),
                            label: ArAuth.emailLabel,
                            controller: _email,
                            ltr: true,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            validator: (value) {
                              final text = (value ?? '').trim();
                              if (text.isEmpty || !text.contains('@') || !text.contains('.')) {
                                return ArValidation.invalidEmail;
                              }
                              return null;
                            },
                          ),
                          AppField(
                            label: ArAuth.passwordLabel,
                            child: TextFormField(
                              key: const Key('login_password'),
                              controller: _password,
                              obscureText: _obscure,
                              textDirection: TextDirection.ltr,
                              textInputAction: TextInputAction.done,
                              onFieldSubmitted: (_) => _submit(),
                              validator: (value) {
                                if ((value ?? '').length < 6) return ArValidation.minPassword;
                                return null;
                              },
                              style: Txt.bodyStrong,
                              decoration: InputDecoration(
                                hintText: '••••••',
                                suffixIcon: IconButton(
                                  onPressed: () => setState(() { _obscure = !_obscure; }),
                                  icon: Icon(
                                    _obscure
                                        ? Icons.visibility_outlined
                                        : Icons.visibility_off_outlined,
                                    size: 18,
                                    color: Palette.muted,
                                  ),
                                ),
                              ),
                            ),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 4),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                              decoration: BoxDecoration(
                                color: Palette.roseSoft,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Row(
                                children: [
                                  const Icon(Icons.error_outline_rounded,
                                      size: 16, color: Palette.rose),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _error!,
                                      key: const Key('login_error'),
                                      style: Txt.small.copyWith(color: Palette.rose),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 10),
                          ],
                          const SizedBox(height: 6),
                          FilledButton(
                            key: const Key('login_submit'),
                            onPressed: _busy ? null : _submit,
                            child: _busy
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : Text(ArAuth.signInButton),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 18),
                    _pillar(ArAuth.featurePipeline),
                    _pillar(ArAuth.featureFollowup),
                    _pillar(ArAuth.featureIsolation),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _pillar(String text) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Container(
            width: 18,
            height: 18,
            decoration: const BoxDecoration(color: Palette.accentSoft, shape: BoxShape.circle),
            child: const Icon(Icons.check_rounded, size: 12, color: Palette.accent),
          ),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: Txt.small)),
        ],
      ),
    );
  }
}
