import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/location.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/storage/token_storage.dart';
import '../../../core/theme/app_theme_palette.dart';
import '../../profile/presentation/settings_controller.dart';
import '../data/auth_repository.dart';
import '../domain/auth_state.dart';
import '../domain/user.dart';

final tokenStorageProvider = Provider<TokenStorage>((ref) {
  return SecureTokenStorage();
});

final dioClientProvider = Provider<DioClient>((ref) {
  final storage = ref.watch(tokenStorageProvider);
  return DioClient(
    tokenStorage: storage,
    onSessionExpired: () {
      ref.read(authControllerProvider.notifier).handleSessionExpired();
    },
    onPasswordChangeRequired: () {
      ref.read(authControllerProvider.notifier).handlePasswordChangeRequired();
    },
  );
});

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  final client = ref.watch(dioClientProvider);
  final storage = ref.watch(tokenStorageProvider);
  return RemoteAuthRepository(dio: client.dio, tokenStorage: storage);
});

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);

class AuthController extends Notifier<AuthState> {
  AuthRepository get _repo => ref.read(authRepositoryProvider);
  TokenStorage get _storage => ref.read(tokenStorageProvider);

  @override
  AuthState build() => const AuthState();

  Future<void> checkSession() async {
    state = state.copyWith(isLoading: true, clearError: true);
    final accessToken = await _storage.getAccessToken();
    if (accessToken == null || accessToken.isEmpty) {
      state = const AuthState(status: AuthStatus.unauthenticated);
      return;
    }

    try {
      final user = await _repo.getMe();
      ref.read(settingsControllerProvider.notifier).syncPaletteFromUser(user.theme);
      if (user.mustChangePassword) {
        state = AuthState(
          status: AuthStatus.mustChangePassword,
          user: user,
        );
        return;
      }

      final locations = await _repo.getLocations();
      final savedLocationId = await _storage.getSelectedLocationId();
      final matched = locations.where((l) => l.id == savedLocationId).toList();
      if (matched.isNotEmpty) {
        state = AuthState(
          status: AuthStatus.authenticated,
          user: user,
          locations: locations,
          selectedLocation: matched.first,
        );
      } else {
        state = AuthState(
          status: AuthStatus.needsLocation,
          user: user,
          locations: locations,
        );
      }
    } on ApiException catch (e) {
      if (e.isNoResponse) {
        state = AuthState(
          status: AuthStatus.unauthenticated,
          errorMessage: e.friendlyMessage,
        );
        return;
      }
      await _storage.clearAll();
      state = const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  Future<bool> login({
    required String identifier,
    required String password,
  }) async {
    state = state.copyWith(
      isLoading: true,
      clearError: true,
      clearTwoFactorChallenge: true,
    );
    try {
      final user = await _repo.login(
        identifier: identifier,
        password: password,
      );
      ref.read(settingsControllerProvider.notifier).syncPaletteFromUser(user.theme);

      if (user.mustChangePassword) {
        state = AuthState(
          status: AuthStatus.mustChangePassword,
          user: user,
        );
        return true;
      }

      final locations = await _repo.getLocations();
      state = AuthState(
        status: AuthStatus.needsLocation,
        user: user,
        locations: locations,
      );
      return true;
    } on TwoFactorRequiredException catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isLoading: false,
        twoFactorChallengeToken: e.challengeToken,
      );
      return false;
    } on ApiException catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isLoading: false,
        errorMessage: e.friendlyMessage,
      );
      return false;
    }
  }

  Future<bool> verifyTwoFactor({required String code}) async {
    final challengeToken = state.twoFactorChallengeToken;
    if (challengeToken == null || challengeToken.isEmpty) return false;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final user = await _repo.verifyTwoFactor(
        challengeToken: challengeToken,
        code: code,
      );

      if (user.mustChangePassword) {
        state = AuthState(
          status: AuthStatus.mustChangePassword,
          user: user,
        );
        return true;
      }

      final locations = await _repo.getLocations();
      state = AuthState(
        status: AuthStatus.needsLocation,
        user: user,
        locations: locations,
      );
      return true;
    } on ApiException catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isLoading: false,
        errorMessage: e.friendlyMessage,
        fieldErrors: e.fieldErrors,
      );
      return false;
    }
  }

  void cancelTwoFactorChallenge() {
    state = state.copyWith(
      clearTwoFactorChallenge: true,
      clearError: true,
    );
  }

  Future<bool> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      await _repo.changePassword(
        currentPassword: currentPassword,
        newPassword: newPassword,
      );
      final updatedUser = state.user?.copyWith(mustChangePassword: false);
      final locations = await _repo.getLocations();
      state = AuthState(
        status: AuthStatus.needsLocation,
        user: updatedUser,
        locations: locations,
      );
      return true;
    } on ApiException catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.friendlyMessage,
        fieldErrors: e.fieldErrors,
      );
      return false;
    }
  }

  Future<void> refreshLocations() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final locations = await _repo.getLocations();
      state = state.copyWith(
        locations: locations,
        isLoading: false,
      );
    } on ApiException catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: e.friendlyMessage,
      );
    }
  }

  Future<User> updateThemePreference(UserTheme theme) async {
    final updated = await _repo.updatePreferences(theme: theme);
    state = state.copyWith(user: updated);
    return updated;
  }

  Future<void> selectLocation(Location location) async {
    await _storage.saveSelectedLocationId(location.id);
    state = state.copyWith(
      status: AuthStatus.authenticated,
      selectedLocation: location,
      clearError: true,
    );
  }

  Future<void> logout() async {
    state = state.copyWith(isLoading: true, clearError: true);
    await _repo.logout();
    state = const AuthState(status: AuthStatus.unauthenticated);
  }

  void handleSessionExpired() {
    state = const AuthState(status: AuthStatus.unauthenticated);
  }

  void handlePasswordChangeRequired() {
    if (state.status == AuthStatus.unauthenticated) return;
    state = state.copyWith(
      status: AuthStatus.mustChangePassword,
      isLoading: false,
    );
  }

  void clearError() {
    state = state.copyWith(clearError: true);
  }
}
