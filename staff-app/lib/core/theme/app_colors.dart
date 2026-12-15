import 'package:flutter/material.dart';

class AppColors {
  // Canvas
  static const canvasStart = Color(0xFF8A9BB5);
  static const canvasEnd = Color(0xFFB7C3D8);
  static const shell = Color(0xFFEEF2F9);
  static const card = Color(0xFFF8FAFD);
  static const cardRaised = Color(0xFFFFFFFF);
  static const muted = Color(0xFFE9EDF5);

  // Text
  static const textPrimary = Color(0xFF0F1424);
  static const textSecondary = Color(0xFF5B6478);
  static const textTertiary = Color(0xFF5C657A);

  // Brand
  static const brand500 = Color(0xFF3B5BFF);
  static const brand400 = Color(0xFF6C86FF);
  static const brand200 = Color(0xFFC9D3FF);
  static const brand100 = Color(0xFFE3E8FF);
  static const ink900 = Color(0xFF0B0F1A);

  // Semantic
  static const healthy = Color(0xFF34C985);
  static const healthyBg = Color(0xFFE4F8EE);
  static const warning = Color(0xFFFF9F43);
  static const warningBg = Color(0xFFFFF1E0);
  static const critical = Color(0xFFFF5C8A);
  static const criticalBg = Color(0xFFFFE6EE);
  static const projected = Color(0xFFB7BDCC);

  // Gradients
  static const gradBackdrop = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [canvasStart, canvasEnd],
  );

  static const gradBarActive = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [brand500, Color(0xFF8FA2FF)],
  );
}

class AppColorsDark {
  static const canvasStart = Color(0xFF0B1020);
  static const canvasEnd = Color(0xFF1A2340);
  static const shell = Color(0xFF121933);
  static const card = Color(0xFF182044);
  static const cardRaised = Color(0xFF1F2955);
  static const muted = Color(0xFF232D5C);

  static const textPrimary = Color(0xFFF2F5FF);
  static const textSecondary = Color(0xFFA7B0CF);
  static const textTertiary = Color(0xFF7782A6);

  static const brand500 = Color(0xFF6C86FF);
  static const ink900 = Color(0xFFF2F5FF);

  static const gradBackdrop = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [canvasStart, canvasEnd],
  );
}
