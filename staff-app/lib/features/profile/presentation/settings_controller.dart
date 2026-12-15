import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/storage/draft_repository.dart';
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

/// Optional storage backend for local settings persistence. Wired in `main.dart`.
final settingsDraftRepositoryProvider = Provider<DraftRepository?>((ref) => null);

final settingsControllerProvider =
    NotifierProvider<SettingsController, AppPreferences>(
  SettingsController.new,
);

class SettingsController extends Notifier<AppPreferences> {
  static const _prefsDraftKey = 'local_app_preferences';

  bool _themeModeEdited = false;
  bool _paletteEdited = false;
  bool _gloveEdited = false;
  bool _hapticsEdited = false;

  @override
  AppPreferences build() {
    Future.microtask(loadLocalPreferences);
    return const AppPreferences();
  }

  /// Hydrates theme mode, color palette, glove mode, and haptics from local storage.
  Future<void> loadLocalPreferences() async {
    final drafts = ref.read(settingsDraftRepositoryProvider);
    if (drafts == null) return;
    try {
      final saved = await drafts.loadDraft(_prefsDraftKey);
      if (saved == null) return;

      final loadedThemeMode = !_themeModeEdited && saved['themeMode'] is String
          ? _parseThemeMode(saved['themeMode'] as String)
          : null;
      final loadedPalette = !_paletteEdited && saved['palette'] is String
          ? UserTheme.fromString(saved['palette'] as String)
          : null;
      final loadedGlove =
          !_gloveEdited && saved['gloveMode'] is bool ? saved['gloveMode'] as bool : null;
      final loadedHaptics = !_hapticsEdited && saved['hapticsEnabled'] is bool
          ? saved['hapticsEnabled'] as bool
          : null;

      if (loadedHaptics != null) {
        AppTheme.hapticsEnabled = loadedHaptics;
      }

      state = state.copyWith(
        themeMode: loadedThemeMode,
        palette: loadedPalette,
        gloveMode: loadedGlove,
        hapticsEnabled: loadedHaptics,
      );
    } catch (_) {
      // Ignore storage initialization failures in minimal test harnesses.
    }
  }

  Future<void> _persistLocal() async {
    final drafts = ref.read(settingsDraftRepositoryProvider);
    if (drafts == null) return;
    try {
      await drafts.saveDraft(_prefsDraftKey, {
        'themeMode': state.themeMode.name,
        'palette': state.palette.value,
        'gloveMode': state.gloveMode,
        'hapticsEnabled': state.hapticsEnabled,
      });
    } catch (_) {
      // Ignore storage failures in minimal test harnesses.
    }
  }

  static ThemeMode _parseThemeMode(String raw) {
    switch (raw) {
      case 'light':
        return ThemeMode.light;
      case 'dark':
        return ThemeMode.dark;
      default:
        return ThemeMode.system;
    }
  }

  void setThemeMode(ThemeMode mode) {
    _themeModeEdited = true;
    state = state.copyWith(themeMode: mode);
    unawaited(_persistLocal());
  }

  void setPalette(UserTheme palette) {
    _paletteEdited = true;
    state = state.copyWith(palette: palette);
    unawaited(_persistLocal());
  }

  void syncPaletteFromUser(UserTheme palette) {
    _paletteEdited = true;
    if (state.palette != palette) {
      state = state.copyWith(palette: palette);
    }
    unawaited(_persistLocal());
  }

  Future<String?> selectThemePalette(UserTheme palette) async {
    final previous = state.palette;
    _paletteEdited = true;
    state = state.copyWith(palette: palette);
    unawaited(_persistLocal());

    final user = ref.read(authControllerProvider).user;
    if (user == null) return null;

    try {
      final updated = await ref
          .read(authControllerProvider.notifier)
          .updateThemePreference(palette);
      state = state.copyWith(palette: updated.theme);
      unawaited(_persistLocal());
      return null;
    } on ApiException catch (e) {
      state = state.copyWith(palette: previous);
      unawaited(_persistLocal());
      return e.friendlyMessage;
    } catch (_) {
      state = state.copyWith(palette: previous);
      unawaited(_persistLocal());
      return 'Unable to save theme preference.';
    }
  }

  void setGloveMode(bool enabled) {
    _gloveEdited = true;
    state = state.copyWith(gloveMode: enabled);
    unawaited(_persistLocal());
  }

  void setHapticsEnabled(bool enabled) {
    _hapticsEdited = true;
    AppTheme.hapticsEnabled = enabled;
    state = state.copyWith(hapticsEnabled: enabled);
    unawaited(_persistLocal());
  }
}
