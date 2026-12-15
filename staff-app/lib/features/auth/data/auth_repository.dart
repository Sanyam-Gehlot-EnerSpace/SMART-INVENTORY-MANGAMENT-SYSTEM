import 'package:dio/dio.dart';

import '../../../core/models/location.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/storage/token_storage.dart';
import '../../../core/theme/app_theme_palette.dart';
import '../domain/user.dart';

class TwoFactorRequiredException implements Exception {
  const TwoFactorRequiredException(this.challengeToken);
  final String challengeToken;
}

abstract class AuthRepository {
  Future<User> login({required String identifier, required String password});
  Future<User> verifyTwoFactor({
    required String challengeToken,
    required String code,
  });
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  });
  Future<User> getMe();
  Future<User> updatePreferences({required UserTheme theme});
  Future<List<Location>> getLocations();
  Future<void> logout();
}

class RemoteAuthRepository implements AuthRepository {
  RemoteAuthRepository({
    required this.dio,
    required this.tokenStorage,
  });

  final Dio dio;
  final TokenStorage tokenStorage;

  @override
  Future<User> login({
    required String identifier,
    required String password,
  }) async {
    try {
      final response = await dio.post<Map<String, dynamic>>(
        '/auth/login',
        data: {
          'identifier': identifier.trim(),
          'password': password,
        },
      );
      final data = response.data?['data'] as Map<String, dynamic>;
      if (data['requiresTwoFactor'] == true) {
        final challenge = data['challengeToken'] as String?;
        if (challenge != null && challenge.isNotEmpty) {
          throw TwoFactorRequiredException(challenge);
        }
      }
      final accessToken = data['accessToken'] as String;
      final refreshToken = data['refreshToken'] as String?;
      await tokenStorage.saveTokens(
        accessToken: accessToken,
        refreshToken: refreshToken,
      );
      return User.fromJson(data['user'] as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<User> verifyTwoFactor({
    required String challengeToken,
    required String code,
  }) async {
    try {
      final response = await dio.post<Map<String, dynamic>>(
        '/auth/login/2fa',
        data: {
          'challengeToken': challengeToken,
          'code': code.trim(),
        },
      );
      final data = response.data?['data'] as Map<String, dynamic>;
      final accessToken = data['accessToken'] as String;
      final refreshToken = data['refreshToken'] as String?;
      await tokenStorage.saveTokens(
        accessToken: accessToken,
        refreshToken: refreshToken,
      );
      return User.fromJson(data['user'] as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    try {
      await dio.post<void>(
        '/auth/change-password',
        data: {
          'currentPassword': currentPassword,
          'newPassword': newPassword,
        },
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<User> getMe() async {
    try {
      final response = await dio.get<Map<String, dynamic>>('/auth/me');
      final data = response.data?['data'] as Map<String, dynamic>;
      return User.fromJson(data);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<User> updatePreferences({required UserTheme theme}) async {
    try {
      final response = await dio.patch<Map<String, dynamic>>(
        '/auth/me/preferences',
        data: {'theme': theme.value},
      );
      final data = response.data?['data'] as Map<String, dynamic>;
      return User.fromJson(data);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<Location>> getLocations() async {
    try {
      final response = await dio.get<Map<String, dynamic>>('/locations');
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((item) => Location.fromJson(item as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<void> logout() async {
    try {
      final refreshToken = await tokenStorage.getRefreshToken();
      await dio.post<void>(
        '/auth/logout',
        data: refreshToken != null ? {'refreshToken': refreshToken} : null,
      );
    } catch (_) {
      // Clear local session regardless of server/network result.
    } finally {
      await tokenStorage.clearAll();
    }
  }
}
