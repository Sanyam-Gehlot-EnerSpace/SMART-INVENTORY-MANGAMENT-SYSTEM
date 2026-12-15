import 'package:flutter/material.dart';

enum UserTheme {
  classic('CLASSIC', 'Classic'),
  ocean('OCEAN', 'Ocean'),
  teal('TEAL', 'Teal'),
  lavender('LAVENDER', 'Lavender'),
  sand('SAND', 'Sand'),
  slate('SLATE', 'Slate');

  const UserTheme(this.value, this.label);

  final String value;
  final String label;

  static UserTheme fromString(String? raw) {
    if (raw == null) return UserTheme.classic;
    return UserTheme.values.firstWhere(
      (e) => e.value == raw,
      orElse: () => UserTheme.classic,
    );
  }
}

@immutable
class ThemePaletteSpec {
  const ThemePaletteSpec({
    required this.canvasStart,
    required this.canvasEnd,
    required this.shell,
    required this.card,
    required this.cardRaised,
    required this.muted,
    required this.textPrimary,
    required this.textSecondary,
    required this.textTertiary,
    required this.brand,
    required this.brand400,
    required this.brandTint,
    required this.brandSoft,
    required this.ink900,
    required this.textOnInk,
    required this.textOnBrand,
  });

  final Color canvasStart;
  final Color canvasEnd;
  final Color shell;
  final Color card;
  final Color cardRaised;
  final Color muted;
  final Color textPrimary;
  final Color textSecondary;
  final Color textTertiary;
  final Color brand;
  final Color brand400;
  final Color brandTint;
  final Color brandSoft;
  final Color ink900;
  final Color textOnInk;
  final Color textOnBrand;

  LinearGradient get backdropGradient => LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [canvasStart, canvasEnd],
      );

  LinearGradient get brandGradient => LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [brand, brand400],
      );
}

ThemePaletteSpec paletteSpecFor(UserTheme theme, Brightness brightness) {
  final isDark = brightness == Brightness.dark;
  return switch ((theme, isDark)) {
    (UserTheme.classic, false) => const ThemePaletteSpec(
        canvasStart: Color(0xFF8A9BB5),
        canvasEnd: Color(0xFFB7C3D8),
        shell: Color(0xFFEEF2F9),
        card: Color(0xFFF8FAFD),
        cardRaised: Color(0xFFFFFFFF),
        muted: Color(0xFFE9EDF5),
        textPrimary: Color(0xFF0F1424),
        textSecondary: Color(0xFF5B6478),
        textTertiary: Color(0xFF5C657A),
        brand: Color(0xFF3B5BFF),
        brand400: Color(0xFF6C86FF),
        brandTint: Color(0xFFF0F3FF),
        brandSoft: Color(0xFFC9D3FF),
        ink900: Color(0xFF0B0F1A),
        textOnInk: Color(0xFFFFFFFF),
        textOnBrand: Color(0xFFFFFFFF),
      ),
    (UserTheme.classic, true) => const ThemePaletteSpec(
        canvasStart: Color(0xFF0B1020),
        canvasEnd: Color(0xFF1A2340),
        shell: Color(0xFF121933),
        card: Color(0xFF182044),
        cardRaised: Color(0xFF1F2955),
        muted: Color(0xFF232D5C),
        textPrimary: Color(0xFFF2F5FF),
        textSecondary: Color(0xFFA7B0CF),
        textTertiary: Color(0xFF98A3C4),
        brand: Color(0xFF8AA0FF),
        brand400: Color(0xFFADC0FF),
        brandTint: Color(0xFF283462),
        brandSoft: Color(0xFFC9D3FF),
        ink900: Color(0xFFF2F5FF),
        textOnInk: Color(0xFF0B0F1A),
        textOnBrand: Color(0xFF0B0F1A),
      ),
    (UserTheme.ocean, false) => const ThemePaletteSpec(
        canvasStart: Color(0xFFEAF3FC),
        canvasEnd: Color(0xFFCFE4F8),
        shell: Color(0xFFF4F9FE),
        card: Color(0xFFFAFCFF),
        cardRaised: Color(0xFFFFFFFF),
        muted: Color(0xFFE5EFF9),
        textPrimary: Color(0xFF0F1424),
        textSecondary: Color(0xFF5B6478),
        textTertiary: Color(0xFF5C657A),
        brand: Color(0xFF0B66C3),
        brand400: Color(0xFF3B8BE0),
        brandTint: Color(0xFFE7F0F9),
        brandSoft: Color(0xFFBBD9F7),
        ink900: Color(0xFF0B0F1A),
        textOnInk: Color(0xFFFFFFFF),
        textOnBrand: Color(0xFFFFFFFF),
      ),
    (UserTheme.ocean, true) => const ThemePaletteSpec(
        canvasStart: Color(0xFF081626),
        canvasEnd: Color(0xFF102A45),
        shell: Color(0xFF0E2036),
        card: Color(0xFF142B47),
        cardRaised: Color(0xFF1B3759),
        muted: Color(0xFF204066),
        textPrimary: Color(0xFFF2F5FF),
        textSecondary: Color(0xFFA7B0CF),
        textTertiary: Color(0xFF98A3C4),
        brand: Color(0xFF66B2FF),
        brand400: Color(0xFF94CAFF),
        brandTint: Color(0xFF1E3E66),
        brandSoft: Color(0xFFBBD9F7),
        ink900: Color(0xFFF2F5FF),
        textOnInk: Color(0xFF081626),
        textOnBrand: Color(0xFF0B0F1A),
      ),
    (UserTheme.teal, false) => const ThemePaletteSpec(
        canvasStart: Color(0xFFE8F6F4),
        canvasEnd: Color(0xFFCBEAE5),
        shell: Color(0xFFF2FAF9),
        card: Color(0xFFF9FDFC),
        cardRaised: Color(0xFFFFFFFF),
        muted: Color(0xFFE3F2EF),
        textPrimary: Color(0xFF0F1424),
        textSecondary: Color(0xFF5B6478),
        textTertiary: Color(0xFF5C657A),
        brand: Color(0xFF0F766E),
        brand400: Color(0xFF259B91),
        brandTint: Color(0xFFE7F1F0),
        brandSoft: Color(0xFFB4E3DE),
        ink900: Color(0xFF0B0F1A),
        textOnInk: Color(0xFFFFFFFF),
        textOnBrand: Color(0xFFFFFFFF),
      ),
    (UserTheme.teal, true) => const ThemePaletteSpec(
        canvasStart: Color(0xFF071B1A),
        canvasEnd: Color(0xFF0F3331),
        shell: Color(0xFF0C2625),
        card: Color(0xFF123331),
        cardRaised: Color(0xFF18423F),
        muted: Color(0xFF1E4F4B),
        textPrimary: Color(0xFFF2F5FF),
        textSecondary: Color(0xFFA7B0CF),
        textTertiary: Color(0xFF98A3C4),
        brand: Color(0xFF4FD1C5),
        brand400: Color(0xFF81E6D9),
        brandTint: Color(0xFF194542),
        brandSoft: Color(0xFFB4E3DE),
        ink900: Color(0xFFF2F5FF),
        textOnInk: Color(0xFF071B1A),
        textOnBrand: Color(0xFF0B0F1A),
      ),
    (UserTheme.lavender, false) => const ThemePaletteSpec(
        canvasStart: Color(0xFFF1EDFC),
        canvasEnd: Color(0xFFDDD3F8),
        shell: Color(0xFFF6F4FD),
        card: Color(0xFFFBF9FF),
        cardRaised: Color(0xFFFFFFFF),
        muted: Color(0xFFEDE7FA),
        textPrimary: Color(0xFF0F1424),
        textSecondary: Color(0xFF5B6478),
        textTertiary: Color(0xFF5C657A),
        brand: Color(0xFF6D28D9),
        brand400: Color(0xFF8B5CF6),
        brandTint: Color(0xFFF0EAFB),
        brandSoft: Color(0xFFD5C4FB),
        ink900: Color(0xFF0B0F1A),
        textOnInk: Color(0xFFFFFFFF),
        textOnBrand: Color(0xFFFFFFFF),
      ),
    (UserTheme.lavender, true) => const ThemePaletteSpec(
        canvasStart: Color(0xFF140E26),
        canvasEnd: Color(0xFF261B47),
        shell: Color(0xFF1C1536),
        card: Color(0xFF241B42),
        cardRaised: Color(0xFF2D2352),
        muted: Color(0xFF362A61),
        textPrimary: Color(0xFFF2F5FF),
        textSecondary: Color(0xFFA7B0CF),
        textTertiary: Color(0xFF98A3C4),
        brand: Color(0xFFB794F4),
        brand400: Color(0xFFD6BCFA),
        brandTint: Color(0xFF392B63),
        brandSoft: Color(0xFFD5C4FB),
        ink900: Color(0xFFF2F5FF),
        textOnInk: Color(0xFF140E26),
        textOnBrand: Color(0xFF0B0F1A),
      ),
    (UserTheme.sand, false) => const ThemePaletteSpec(
        canvasStart: Color(0xFFFAF3EA),
        canvasEnd: Color(0xFFF0E0CB),
        shell: Color(0xFFFCF8F2),
        card: Color(0xFFFFFDF9),
        cardRaised: Color(0xFFFFFFFF),
        muted: Color(0xFFF3EAD9),
        textPrimary: Color(0xFF0F1424),
        textSecondary: Color(0xFF5B6478),
        textTertiary: Color(0xFF5C657A),
        brand: Color(0xFF8A5A2B),
        brand400: Color(0xFFB07943),
        brandTint: Color(0xFFF3EEEA),
        brandSoft: Color(0xFFE7CEB5),
        ink900: Color(0xFF0B0F1A),
        textOnInk: Color(0xFFFFFFFF),
        textOnBrand: Color(0xFFFFFFFF),
      ),
    (UserTheme.sand, true) => const ThemePaletteSpec(
        canvasStart: Color(0xFF1B140E),
        canvasEnd: Color(0xFF302419),
        shell: Color(0xFF231A12),
        card: Color(0xFF2C2118),
        cardRaised: Color(0xFF382A1F),
        muted: Color(0xFF443326),
        textPrimary: Color(0xFFF2F5FF),
        textSecondary: Color(0xFFD4C5B4),
        textTertiary: Color(0xFFAEA090),
        brand: Color(0xFFE0A96D),
        brand400: Color(0xFFECC294),
        brandTint: Color(0xFF473626),
        brandSoft: Color(0xFFE7CEB5),
        ink900: Color(0xFFF2F5FF),
        textOnInk: Color(0xFF1B140E),
        textOnBrand: Color(0xFF0B0F1A),
      ),
    (UserTheme.slate, false) => const ThemePaletteSpec(
        canvasStart: Color(0xFFEEF1F5),
        canvasEnd: Color(0xFFD9E0E9),
        shell: Color(0xFFF5F7FA),
        card: Color(0xFFFAFBFD),
        cardRaised: Color(0xFFFFFFFF),
        muted: Color(0xFFE6EBF1),
        textPrimary: Color(0xFF0F1424),
        textSecondary: Color(0xFF5B6478),
        textTertiary: Color(0xFF5C657A),
        brand: Color(0xFF334155),
        brand400: Color(0xFF52637A),
        brandTint: Color(0xFFEBECEE),
        brandSoft: Color(0xFFCBD5E1),
        ink900: Color(0xFF0B0F1A),
        textOnInk: Color(0xFFFFFFFF),
        textOnBrand: Color(0xFFFFFFFF),
      ),
    (UserTheme.slate, true) => const ThemePaletteSpec(
        canvasStart: Color(0xFF0F141C),
        canvasEnd: Color(0xFF1E293B),
        shell: Color(0xFF161D28),
        card: Color(0xFF1E2736),
        cardRaised: Color(0xFF273244),
        muted: Color(0xFF313E54),
        textPrimary: Color(0xFFF2F5FF),
        textSecondary: Color(0xFFB0BCCB),
        textTertiary: Color(0xFF96A3B5),
        brand: Color(0xFFA2B1C6),
        brand400: Color(0xFFCBD5E1),
        brandTint: Color(0xFF283244),
        brandSoft: Color(0xFFCBD5E1),
        ink900: Color(0xFFF2F5FF),
        textOnInk: Color(0xFF0F141C),
        textOnBrand: Color(0xFF0B0F1A),
      ),
  };
}
