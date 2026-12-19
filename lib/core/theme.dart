import 'package:flutter/material.dart';

/// The product's palette, taken from the web app so the phone reads as the same product:
/// the brand blue, the emerald that marks money that landed, and the cool page grey.
abstract final class Palette {
  static const brand = Color(0xFF1E40AF);
  static const brandDark = Color(0xFF172E7A);
  static const brandLight = Color(0xFFEFF4FF);
  static const accent = Color(0xFF10B981);
  static const accentSoft = Color(0xFFECFDF5);
  static const page = Color(0xFFF6F8FB);
  static const card = Color(0xFFFFFFFF);
  static const border = Color(0xFFE2E8F0);
  static const borderSoft = Color(0xFFF1F5F9);
  static const ink = Color(0xFF0F172A);
  static const inkSoft = Color(0xFF334155);
  static const muted = Color(0xFF64748B);
  static const mutedSoft = Color(0xFF94A3B8);

  static const amber = Color(0xFFF59E0B);
  static const amberSoft = Color(0xFFFEF3C7);
  static const rose = Color(0xFFE11D48);
  static const roseSoft = Color(0xFFFFE4E6);
  static const sky = Color(0xFF0EA5E9);
  static const skySoft = Color(0xFFE0F2FE);
  static const violet = Color(0xFF7C3AED);
  static const violetSoft = Color(0xFFF3E8FF);
  static const slate = Color(0xFF64748B);
  static const slateSoft = Color(0xFFF1F5F9);
}

/// Stage and status colours are stored as names, so one table turns them into paint.
Color stageColor(String? name) {
  switch (name) {
    case 'blue':
      return const Color(0xFF155DFC);
    case 'emerald':
    case 'green':
      return Palette.accent;
    case 'amber':
    case 'yellow':
      return Palette.amber;
    case 'rose':
    case 'red':
      return Palette.rose;
    case 'violet':
    case 'purple':
      return Palette.violet;
    case 'sky':
    case 'cyan':
      return Palette.sky;
    case 'slate':
    case 'gray':
    default:
      return Palette.slate;
  }
}

abstract final class Insets {
  static const page = EdgeInsets.fromLTRB(16, 12, 16, 16);
  static const card = EdgeInsets.all(16);
  static const gap = SizedBox(height: 12);
  static const gapSmall = SizedBox(height: 8);
}

abstract final class Radii {
  static const card = 16.0;
  static const field = 12.0;
  static const pill = 999.0;
}

/// Text styles. Sizes are phone sizes: nothing here is a desktop table.
abstract final class Txt {
  static const String family = 'IBM Plex Sans Arabic';

  static const h1 = TextStyle(
    fontFamily: family,
    fontSize: 19,
    fontWeight: FontWeight.w700,
    color: Palette.ink,
    height: 1.35,
  );
  static const h2 = TextStyle(
    fontFamily: family,
    fontSize: 15,
    fontWeight: FontWeight.w700,
    color: Palette.ink,
    height: 1.35,
  );
  static const body = TextStyle(
    fontFamily: family,
    fontSize: 13,
    fontWeight: FontWeight.w400,
    color: Palette.inkSoft,
    height: 1.5,
  );
  static const bodyStrong = TextStyle(
    fontFamily: family,
    fontSize: 13,
    fontWeight: FontWeight.w600,
    color: Palette.ink,
    height: 1.45,
  );
  static const small = TextStyle(
    fontFamily: family,
    fontSize: 11.5,
    fontWeight: FontWeight.w400,
    color: Palette.muted,
    height: 1.4,
  );
  static const smallStrong = TextStyle(
    fontFamily: family,
    fontSize: 11.5,
    fontWeight: FontWeight.w600,
    color: Palette.muted,
    height: 1.4,
  );
  static const money = TextStyle(
    fontFamily: family,
    fontSize: 17,
    fontWeight: FontWeight.w700,
    color: Palette.ink,
    height: 1.3,
  );
  static const tileLabel = TextStyle(
    fontFamily: family,
    fontSize: 11.5,
    fontWeight: FontWeight.w600,
    color: Palette.muted,
    height: 1.35,
  );
  static const button = TextStyle(
    fontFamily: family,
    fontSize: 13.5,
    fontWeight: FontWeight.w600,
    height: 1.2,
  );
}

ThemeData buildTheme() {
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(
      seedColor: Palette.brand,
      primary: Palette.brand,
      secondary: Palette.accent,
      surface: Palette.card,
    ),
    scaffoldBackgroundColor: Palette.page,
    fontFamily: Txt.family,
  );

  return base.copyWith(
    textTheme: base.textTheme.apply(
      fontFamily: Txt.family,
      bodyColor: Palette.ink,
      displayColor: Palette.ink,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: Palette.card,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      centerTitle: false,
      foregroundColor: Palette.ink,
      titleTextStyle: Txt.h2,
    ),
    dividerTheme: const DividerThemeData(color: Palette.borderSoft, thickness: 1, space: 1),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: Palette.brand,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(48),
        textStyle: Txt.button,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.field)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: Palette.ink,
        minimumSize: const Size.fromHeight(48),
        textStyle: Txt.button,
        side: const BorderSide(color: Palette.border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.field)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: Palette.brand,
        textStyle: Txt.button,
        minimumSize: const Size(44, 44),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Palette.page,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      hintStyle: Txt.body.copyWith(color: Palette.mutedSoft),
      labelStyle: Txt.small,
      errorStyle: Txt.small.copyWith(color: Palette.rose),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.field),
        borderSide: const BorderSide(color: Palette.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.field),
        borderSide: const BorderSide(color: Palette.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.field),
        borderSide: const BorderSide(color: Palette.brand, width: 1.5),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.field),
        borderSide: const BorderSide(color: Palette.rose),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(Radii.field),
        borderSide: const BorderSide(color: Palette.rose, width: 1.5),
      ),
    ),
    chipTheme: base.chipTheme.copyWith(
      backgroundColor: Palette.slateSoft,
      labelStyle: Txt.smallStrong.copyWith(color: Palette.inkSoft),
      side: BorderSide.none,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.pill)),
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: Palette.ink,
      contentTextStyle: Txt.body.copyWith(color: Colors.white),
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.field)),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: Palette.card,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: Palette.brand),
  );
}
