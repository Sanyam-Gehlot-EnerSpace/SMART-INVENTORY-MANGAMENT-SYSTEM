import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';

class AppPreferences {
  const AppPreferences({
    this.themeMode = ThemeMode.system,
    this.gloveMode = false,
    this.hapticsEnabled = true,
  });

  final ThemeMode themeMode;
  final bool gloveMode;
  final bool hapticsEnabled;

  AppPreferences copyWith({
    ThemeMode? themeMode,
    bool? gloveMode,
    bool? hapticsEnabled,
  }) {
    return AppPreferences(
      themeMode: themeMode ?? this.themeMode,
      gloveMode: gloveMode ?? this.gloveMode,
      hapticsEnabled: hapticsEnabled ?? this.hapticsEnabled,
    );
  }
}

final settingsControllerProvider =
    NotifierProvider<SettingsController, AppPreferences>(
  SettingsController.new,
);

class SettingsController extends Notifier<AppPreferences> {
  @override
  AppPreferences build() => const AppPreferences();

  void setThemeMode(ThemeMode mode) {
    state = state.copyWith(themeMode: mode);
  }

  void setGloveMode(bool enabled) {
    state = state.copyWith(gloveMode: enabled);
  }

  void setHapticsEnabled(bool enabled) {
    AppTheme.hapticsEnabled = enabled;
    state = state.copyWith(hapticsEnabled: enabled);
  }
}
