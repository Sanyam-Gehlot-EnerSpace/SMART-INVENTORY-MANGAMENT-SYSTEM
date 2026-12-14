import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/app_notification.dart';

abstract class AlertsRepository {
  Future<List<AppNotification>> listNotifications({bool unreadOnly = false});
  Future<AppNotification> markRead(String id);
}

class RemoteAlertsRepository implements AlertsRepository {
  RemoteAlertsRepository(this._dio);

  final Dio _dio;

  @override
  Future<List<AppNotification>> listNotifications({
    bool unreadOnly = false,
  }) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/notifications',
        queryParameters: unreadOnly ? const {'unread': true} : null,
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => AppNotification.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<AppNotification> markRead(String id) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/notifications/$id/read',
      );
      return AppNotification.fromJson(
        response.data?['data'] as Map<String, dynamic>,
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}

final alertsRepositoryProvider = Provider<AlertsRepository>((ref) {
  return RemoteAlertsRepository(ref.watch(dioClientProvider).dio);
});

final alertsUnreadOnlyProvider =
    NotifierProvider<AlertsUnreadNotifier, bool>(AlertsUnreadNotifier.new);

class AlertsUnreadNotifier extends Notifier<bool> {
  @override
  bool build() => false;

  void setUnreadOnly(bool value) => state = value;
}

final alertsListProvider = FutureProvider<List<AppNotification>>((ref) {
  final unreadOnly = ref.watch(alertsUnreadOnlyProvider);
  return ref
      .read(alertsRepositoryProvider)
      .listNotifications(unreadOnly: unreadOnly);
});
