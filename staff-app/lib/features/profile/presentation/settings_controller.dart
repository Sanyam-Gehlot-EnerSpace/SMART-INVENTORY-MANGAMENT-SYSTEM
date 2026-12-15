import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_theme_palette.dart';
import '../../auth/presentation/auth_controller.dart';

class AppPreferences {
  const AppPreferences({
    this.themeMode = ThemeMode.system,
    this.palette = UserTheme.classic,
    this.gloveMode = false,
    this.hapticsEnabled = true,
  });

  final ThemeMode themeMode;
  final UserTheme palette;
  final bool gloveMode;
  final bool hapticsEnabled;

  AppPreferences copyWith({
    ThemeMode? themeMode,
    UserTheme? palette,
    bool? gloveMode,
    bool? hapticsEnabled,
  }) {
    return AppPreferences(
      themeMode: themeMode ?? this.themeMode,
      palette: palette ?? this.palette,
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

  void setPalette(UserTheme palette) {
    state = state.copyWith(palette: palette);
  }

  void syncPaletteFromUser(UserTheme palette) {
    if (state.palette != palette) {
      state = state.copyWith(palette: palette);
    }
  }

  Future<String?> selectThemePalette(UserTheme palette) async {
    final previous = state.palette;
    state = state.copyWith(palette: palette);

    final user = ref.read(authControllerProvider).user;
    if (user == null) return null;

    try {
      final updated = await ref
          .read(authControllerProvider.notifier)
          .updateThemePreference(palette);
      state = state.copyWith(palette: updated.theme);
      return null;
    } on ApiException catch (e) {
      state = state.copyWith(palette: previous);
      return e.friendlyMessage;
    } catch (_) {
      state = state.copyWith(palette: previous);
      return 'Unable to save theme preference.';
    }
  }

  void setGloveMode(bool enabled) {
    state = state.copyWith(gloveMode: enabled);
  }

  void setHapticsEnabled(bool enabled) {
    AppTheme.hapticsEnabled = enabled;
    state = state.copyWith(hapticsEnabled: enabled);
  }
}
