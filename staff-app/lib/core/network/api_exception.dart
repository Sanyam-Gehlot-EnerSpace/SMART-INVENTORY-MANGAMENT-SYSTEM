import 'package:dio/dio.dart';

class ApiException implements Exception {
  const ApiException({
    required this.code,
    required this.message,
    this.statusCode,
    this.details = const [],
  });

  final String code;
  final String message;
  final int? statusCode;
  final List<dynamic> details;

  /// True when the server returned an HTTP error status.
  bool get isServerRejection => statusCode != null;

  /// True when the request failed before receiving any HTTP response (timeout, offline, etc.).
  bool get isNoResponse => statusCode == null;

  /// Maps backend `error.details` (`[{ field, message }]`) into a field -> message map.
  Map<String, String> get fieldErrors {
    final map = <String, String>{};
    for (final entry in details) {
      if (entry is Map) {
        final field = entry['field'];
        final msg = entry['message'];
        if (field is String &&
            field.isNotEmpty &&
            msg is String &&
            msg.isNotEmpty) {
          map[field] = msg;
        }
      }
    }
    return map;
  }

  String get friendlyMessage {
    switch (code) {
      case 'INVALID_CREDENTIALS':
        return 'Incorrect email/phone or password.';
      case 'ACCOUNT_LOCKED':
        return 'Your account is locked after failed attempts. Contact an admin.';
      case 'RATE_LIMITED':
        return 'Too many attempts. Please wait a moment and try again.';
      case 'PASSWORD_CHANGE_REQUIRED':
        return 'You must change your temporary password before continuing.';
      case 'UNAUTHENTICATED':
        return 'Your session has expired. Please sign in again.';
      case 'FORBIDDEN':
      case 'LOCATION_FORBIDDEN':
        return 'You do not have access to perform this action.';
      case 'INSUFFICIENT_STOCK':
        return 'Insufficient available stock for this operation.';
      case 'NETWORK_ERROR':
        return 'Cannot reach the server. Check your connection and try again.';
      default:
        return message.isNotEmpty ? message : 'Something went wrong.';
    }
  }

  factory ApiException.fromDioException(DioException error) {
    final response = error.response;
    final status = response?.statusCode;
    final data = response?.data;

    if (data is Map<String, dynamic> && data['error'] is Map<String, dynamic>) {
      final err = data['error'] as Map<String, dynamic>;
      return ApiException(
        code: err['code'] as String? ?? 'UNKNOWN_ERROR',
        message: err['message'] as String? ?? 'Request failed',
        statusCode: status,
        details: (err['details'] as List<dynamic>?) ?? const [],
      );
    }

    if (error.type == DioExceptionType.connectionError ||
        error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout) {
      return ApiException(
        code: 'NETWORK_ERROR',
        message: error.message ?? 'Network error',
        statusCode: status,
      );
    }

    return ApiException(
      code: 'HTTP_${status ?? 0}',
      message: error.message ?? 'Request failed',
      statusCode: status,
    );
  }

  @override
  String toString() => 'ApiException($code, $statusCode): $message';
}
