import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import '../storage/token_storage.dart';
import 'api_config.dart';
import 'api_exception.dart';

dynamic _decodeJsonPayload(String text) => jsonDecode(text);

Future<dynamic> _parseJsonInIsolate(String text) {
  return compute(_decodeJsonPayload, text);
}

class DioClient {
  DioClient({
    required this.tokenStorage,
    String? baseUrl,
    Dio? refreshDio,
    this.onSessionExpired,
    this.onPasswordChangeRequired,
  }) {
    final resolvedBaseUrl = baseUrl ?? ApiConfig.baseUrl;
    _dio = Dio(
      BaseOptions(
        baseUrl: resolvedBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        headers: const {
          'X-Client': 'mobile',
          'Accept': 'application/json',
        },
      ),
    )..transformer = (BackgroundTransformer()..jsonDecodeCallback = _parseJsonInIsolate);

    _refreshDio = refreshDio ??
        (Dio(
          BaseOptions(
            baseUrl: resolvedBaseUrl,
            connectTimeout: const Duration(seconds: 15),
            receiveTimeout: const Duration(seconds: 15),
            headers: const {
              'X-Client': 'mobile',
              'Accept': 'application/json',
            },
          ),
        )..transformer = (BackgroundTransformer()..jsonDecodeCallback = _parseJsonInIsolate));

    _dio.interceptors.add(
      _AuthInterceptor(
        dio: _dio,
        refreshDio: _refreshDio,
        tokenStorage: tokenStorage,
        onSessionExpired: onSessionExpired,
        onPasswordChangeRequired: onPasswordChangeRequired,
      ),
    );
  }

  late final Dio _dio;
  late final Dio _refreshDio;
  final TokenStorage tokenStorage;
  final VoidCallback? onSessionExpired;
  final VoidCallback? onPasswordChangeRequired;
  final Uuid _uuid = const Uuid();

  Dio get dio => _dio;

  String newIdempotencyKey() => _uuid.v4();
}

class _AuthInterceptor extends Interceptor {
  _AuthInterceptor({
    required this.dio,
    required this.refreshDio,
    required this.tokenStorage,
    this.onSessionExpired,
    this.onPasswordChangeRequired,
  });

  final Dio dio;
  final Dio refreshDio;
  final TokenStorage tokenStorage;
  final VoidCallback? onSessionExpired;
  final VoidCallback? onPasswordChangeRequired;

  Future<String?>? _refreshInFlight;

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    options.headers['X-Client'] = 'mobile';
    final token = await tokenStorage.getAccessToken();
    if (token != null &&
        token.isNotEmpty &&
        !options.headers.containsKey('Authorization')) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final status = err.response?.statusCode;
    final path = err.requestOptions.path;

    if (status == 403) {
      final apiErr = ApiException.fromDioException(err);
      if (apiErr.code == 'PASSWORD_CHANGE_REQUIRED') {
        onPasswordChangeRequired?.call();
      }
      handler.next(err);
      return;
    }

    final isAuthEndpoint =
        path.endsWith('/auth/login') || path.endsWith('/auth/refresh');
    final alreadyRetried = err.requestOptions.extra['_retried'] == true;

    if (status != 401 || isAuthEndpoint || alreadyRetried) {
      handler.next(err);
      return;
    }

    try {
      final newAccessToken = await _refreshOnce();
      if (newAccessToken == null || newAccessToken.isEmpty) {
        await tokenStorage.clearAll();
        onSessionExpired?.call();
        handler.next(err);
        return;
      }

      final requestOptions = err.requestOptions;
      requestOptions.extra['_retried'] = true;
      requestOptions.headers['Authorization'] = 'Bearer $newAccessToken';
      requestOptions.headers['X-Client'] = 'mobile';

      final retryResponse = await dio.fetch<dynamic>(requestOptions);
      handler.resolve(retryResponse);
    } on DioException catch (retryError) {
      handler.next(retryError);
    }
  }

  Future<String?> _refreshOnce() {
    if (_refreshInFlight != null) {
      return _refreshInFlight!;
    }

    final completer = Completer<String?>();
    _refreshInFlight = completer.future;

    () async {
      try {
        final refreshToken = await tokenStorage.getRefreshToken();
        if (refreshToken == null || refreshToken.isEmpty) {
          completer.complete(null);
          return;
        }

        final response = await refreshDio.post<Map<String, dynamic>>(
          '/auth/refresh',
          data: {'refreshToken': refreshToken},
          options: Options(headers: const {'X-Client': 'mobile'}),
        );

        final data = response.data?['data'] as Map<String, dynamic>?;
        final newAccess = data?['accessToken'] as String?;
        final newRefresh = data?['refreshToken'] as String?;

        if (newAccess == null || newAccess.isEmpty) {
          completer.complete(null);
          return;
        }

        await tokenStorage.saveTokens(
          accessToken: newAccess,
          refreshToken: newRefresh,
        );
        completer.complete(newAccess);
      } catch (_) {
        completer.complete(null);
      } finally {
        _refreshInFlight = null;
      }
    }();

    return completer.future;
  }
}
