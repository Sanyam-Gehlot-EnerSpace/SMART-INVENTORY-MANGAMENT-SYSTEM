import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'app_text.dart';
import 'app_theme_palette.dart';
import 'app_tokens.dart';

/// Application light and dark Material 3 themes aligned with DESIGN_STAFF_MOBILE.md §3 & §12.
class AppTheme {
  static const double minTouchTarget = 48.0;
  static const double primaryActionHeight = 56.0;
  static const Curve softEase = Cubic(0.22, 1, 0.36, 1);

  static ThemeData light({UserTheme palette = UserTheme.classic}) {
    final tokens = AppTokens.fromPalette(palette, Brightness.light);
    final colorScheme = ColorScheme.fromSeed(
      seedColor: tokens.brand,
      brightness: Brightness.light,
    );
    return _baseTheme(colorScheme, tokens);
  }

  static ThemeData dark({UserTheme palette = UserTheme.classic}) {
    final tokens = AppTokens.fromPalette(palette, Brightness.dark);
    final colorScheme = ColorScheme.fromSeed(
      seedColor: tokens.brand,
      brightness: Brightness.dark,
    );
    return _baseTheme(colorScheme, tokens);
  }

  static ThemeData _baseTheme(ColorScheme colorScheme, AppTokens tokens) {
    return ThemeData(
      useMaterial3: true,
      fontFamily: 'PlusJakartaSans',
      colorScheme: colorScheme,
      scaffoldBackgroundColor: Colors.transparent,
      splashFactory: InkSparkle.splashFactory,
      extensions: [tokens],
      materialTapTargetSize: MaterialTapTargetSize.padded,
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
          TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
        },
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        foregroundColor: tokens.textPrimary,
        titleTextStyle: AppText.h1.copyWith(color: tokens.textPrimary),
      ),
      textTheme: TextTheme(
        displayLarge: AppText.displayXL.copyWith(color: tokens.textPrimary),
        displayMedium: AppText.displayLg.copyWith(color: tokens.textPrimary),
        headlineMedium: AppText.h1.copyWith(color: tokens.textPrimary),
        titleLarge: AppText.h2.copyWith(color: tokens.textPrimary),
        bodyLarge: AppText.body.copyWith(color: tokens.textPrimary),
        bodyMedium: AppText.body.copyWith(color: tokens.textPrimary),
        bodySmall: AppText.bodySm.copyWith(color: tokens.textSecondary),
        labelMedium: AppText.label.copyWith(color: tokens.textPrimary),
        labelSmall: AppText.label.copyWith(color: tokens.textSecondary),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(minTouchTarget, minTouchTarget),
          backgroundColor: tokens.primaryPillBg,
          foregroundColor: tokens.primaryPillFg,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.pill),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(minTouchTarget, minTouchTarget),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.pill),
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          minimumSize: const Size(minTouchTarget, minTouchTarget),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.pill),
          ),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          minimumSize: const Size(minTouchTarget, minTouchTarget),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: tokens.cardRaised,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.inner),
          borderSide: BorderSide(color: tokens.cardBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.inner),
          borderSide: BorderSide(color: tokens.cardBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.inner),
          borderSide: BorderSide(color: tokens.brand, width: 2),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpace.lg,
          vertical: 14,
        ),
      ),
      cardTheme: CardThemeData(
        elevation: 0,
        color: tokens.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.card),
          side: BorderSide(color: tokens.cardBorder),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: tokens.muted,
        selectedColor: tokens.primaryPillBg,
        labelStyle: AppText.label.copyWith(color: tokens.textPrimary),
        secondaryLabelStyle: AppText.label.copyWith(color: tokens.primaryPillFg),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.pill),
        ),
      ),
    );
  }

  static bool hapticsEnabled = true;

  static Future<void> hapticTap() async {
    if (!hapticsEnabled) return;
    await HapticFeedback.selectionClick();
  }

  static Future<void> hapticSuccess() async {
    if (!hapticsEnabled) return;
    await HapticFeedback.lightImpact();
  }
}
