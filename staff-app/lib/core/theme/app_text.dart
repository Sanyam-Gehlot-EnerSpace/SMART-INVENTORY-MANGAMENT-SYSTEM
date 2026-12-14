import 'package:flutter/material.dart';

import 'app_colors.dart';

class AppText {
  static const _f = 'PlusJakartaSans';
  static const monoFamily = 'JetBrainsMono';

  static const displayXL = TextStyle(
    fontFamily: _f,
    fontSize: 56,
    height: 60 / 56,
    fontWeight: FontWeight.w300,
    letterSpacing: -1.2,
    fontFeatures: [FontFeature.tabularFigures()],
    color: AppColors.textPrimary,
  );

  static const displayLg = TextStyle(
    fontFamily: _f,
    fontSize: 44,
    height: 48 / 44,
    fontWeight: FontWeight.w300,
    letterSpacing: -0.9,
    fontFeatures: [FontFeature.tabularFigures()],
    color: AppColors.textPrimary,
  );

  static const h1 = TextStyle(
    fontFamily: _f,
    fontSize: 26,
    height: 32 / 26,
    fontWeight: FontWeight.w500,
  );

  static const h2 = TextStyle(
    fontFamily: _f,
    fontSize: 20,
    height: 26 / 20,
    fontWeight: FontWeight.w500,
  );

  static const body = TextStyle(
    fontFamily: _f,
    fontSize: 16,
    height: 24 / 16,
    fontWeight: FontWeight.w400,
  );

  static const bodySm = TextStyle(
    fontFamily: _f,
    fontSize: 13,
    height: 18 / 13,
    fontWeight: FontWeight.w400,
    color: AppColors.textSecondary,
  );

  static const label = TextStyle(
    fontFamily: _f,
    fontSize: 12,
    height: 16 / 12,
    fontWeight: FontWeight.w600,
  );

  static const mono = TextStyle(
    fontFamily: monoFamily,
    fontSize: 14,
    height: 20 / 14,
    fontWeight: FontWeight.w500,
    fontFeatures: [FontFeature.tabularFigures()],
  );
}
