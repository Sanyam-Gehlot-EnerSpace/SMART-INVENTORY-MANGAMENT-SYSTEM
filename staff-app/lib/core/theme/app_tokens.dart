import 'package:flutter/material.dart';

import 'app_theme_palette.dart';

class AppSpace {
  static const xs = 4.0;
  static const sm = 8.0;
  static const md = 12.0;
  static const lg = 16.0;
  static const xl = 20.0;
  static const x2 = 24.0;
  static const x3 = 32.0;
  static const x4 = 40.0;
}

class AppRadius {
  static const card = 28.0;
  static const inner = 20.0;
  static const pill = 999.0;
  static const bar = 12.0;
}

class AppShadow {
  static final card = [
    BoxShadow(
      color: const Color(0xFF1E2850).withValues(alpha: 0.12),
      blurRadius: 24,
      offset: const Offset(0, 8),
      spreadRadius: -12,
    ),
  ];

  static final float = [
    BoxShadow(
      color: const Color(0xFF1E2850).withValues(alpha: 0.25),
      blurRadius: 32,
      offset: const Offset(0, 12),
      spreadRadius: -8,
    ),
  ];
}

class AppTokens extends ThemeExtension<AppTokens> {
  const AppTokens({
    required this.backdropGradient,
    required this.shell,
    required this.card,
    required this.cardRaised,
    required this.muted,
    required this.cardBorder,
    required this.textPrimary,
    required this.textSecondary,
    required this.textTertiary,
    required this.brand,
    required this.brandTint,
    required this.brandSoft,
    required this.brandGradient,
    required this.textOnBrand,
    required this.primaryPillBg,
    required this.primaryPillFg,
  });

  final LinearGradient backdropGradient;
  final Color shell;
  final Color card;
  final Color cardRaised;
  final Color muted;
  final Color cardBorder;
  final Color textPrimary;
  final Color textSecondary;
  final Color textTertiary;
  final Color brand;
  final Color brandTint;
  final Color brandSoft;
  final LinearGradient brandGradient;
  final Color textOnBrand;
  final Color primaryPillBg;
  final Color primaryPillFg;

  static AppTokens fromPalette(UserTheme theme, Brightness brightness) {
    final spec = paletteSpecFor(theme, brightness);
    final isDark = brightness == Brightness.dark;
    return AppTokens(
      backdropGradient: spec.backdropGradient,
      shell: spec.shell,
      card: spec.card,
      cardRaised: spec.cardRaised,
      muted: spec.muted,
      cardBorder: Colors.white.withValues(alpha: isDark ? 0.12 : 0.7),
      textPrimary: spec.textPrimary,
      textSecondary: spec.textSecondary,
      textTertiary: spec.textTertiary,
      brand: spec.brand,
      brandTint: spec.brandTint,
      brandSoft: spec.brandSoft,
      brandGradient: spec.brandGradient,
      textOnBrand: spec.textOnBrand,
      primaryPillBg: spec.ink900,
      primaryPillFg: spec.textOnInk,
    );
  }

  static final light = fromPalette(UserTheme.classic, Brightness.light);

  static final dark = fromPalette(UserTheme.classic, Brightness.dark);

  @override
  AppTokens copyWith({
    LinearGradient? backdropGradient,
    Color? shell,
    Color? card,
    Color? cardRaised,
    Color? muted,
    Color? cardBorder,
    Color? textPrimary,
    Color? textSecondary,
    Color? textTertiary,
    Color? brand,
    Color? brandTint,
    Color? brandSoft,
    LinearGradient? brandGradient,
    Color? textOnBrand,
    Color? primaryPillBg,
    Color? primaryPillFg,
  }) {
    return AppTokens(
      backdropGradient: backdropGradient ?? this.backdropGradient,
      shell: shell ?? this.shell,
      card: card ?? this.card,
      cardRaised: cardRaised ?? this.cardRaised,
      muted: muted ?? this.muted,
      cardBorder: cardBorder ?? this.cardBorder,
      textPrimary: textPrimary ?? this.textPrimary,
      textSecondary: textSecondary ?? this.textSecondary,
      textTertiary: textTertiary ?? this.textTertiary,
      brand: brand ?? this.brand,
      brandTint: brandTint ?? this.brandTint,
      brandSoft: brandSoft ?? this.brandSoft,
      brandGradient: brandGradient ?? this.brandGradient,
      textOnBrand: textOnBrand ?? this.textOnBrand,
      primaryPillBg: primaryPillBg ?? this.primaryPillBg,
      primaryPillFg: primaryPillFg ?? this.primaryPillFg,
    );
  }

  @override
  AppTokens lerp(covariant ThemeExtension<AppTokens>? other, double t) {
    if (other is! AppTokens) return this;
    return AppTokens(
      backdropGradient:
          LinearGradient.lerp(backdropGradient, other.backdropGradient, t) ??
              backdropGradient,
      shell: Color.lerp(shell, other.shell, t) ?? shell,
      card: Color.lerp(card, other.card, t) ?? card,
      cardRaised: Color.lerp(cardRaised, other.cardRaised, t) ?? cardRaised,
      muted: Color.lerp(muted, other.muted, t) ?? muted,
      cardBorder: Color.lerp(cardBorder, other.cardBorder, t) ?? cardBorder,
      textPrimary: Color.lerp(textPrimary, other.textPrimary, t) ?? textPrimary,
      textSecondary:
          Color.lerp(textSecondary, other.textSecondary, t) ?? textSecondary,
      textTertiary:
          Color.lerp(textTertiary, other.textTertiary, t) ?? textTertiary,
      brand: Color.lerp(brand, other.brand, t) ?? brand,
      brandTint: Color.lerp(brandTint, other.brandTint, t) ?? brandTint,
      brandSoft: Color.lerp(brandSoft, other.brandSoft, t) ?? brandSoft,
      brandGradient: LinearGradient.lerp(brandGradient, other.brandGradient, t) ??
          brandGradient,
      textOnBrand:
          Color.lerp(textOnBrand, other.textOnBrand, t) ?? textOnBrand,
      primaryPillBg:
          Color.lerp(primaryPillBg, other.primaryPillBg, t) ?? primaryPillBg,
      primaryPillFg:
          Color.lerp(primaryPillFg, other.primaryPillFg, t) ?? primaryPillFg,
    );
  }
}

extension AppTokensContext on BuildContext {
  AppTokens get tokens =>
      Theme.of(this).extension<AppTokens>() ?? AppTokens.light;
}
