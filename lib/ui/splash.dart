import 'package:flutter/material.dart';

import '../core/strings.dart';
import '../core/theme.dart';

/// What the person sees while the app checks whether they are already signed in: the mark and
/// the product's name, on the page colour, for the moment that takes.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Palette.card,
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(20),
              child: Image.asset('assets/images/logo.png', width: 84, height: 84),
            ),
            const SizedBox(height: 16),
            Text(ArApp.title, style: Txt.h1.copyWith(fontSize: 24)),
            const SizedBox(height: 4),
            Text(ArApp.subtitle, style: Txt.small),
            const SizedBox(height: 26),
            const SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(strokeWidth: 2.2),
            ),
          ],
        ),
      ),
    );
  }
}
