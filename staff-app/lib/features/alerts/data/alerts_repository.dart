import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/paginated_list.dart';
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
    final page = await listNotificationsPage(
      unreadOnly: unreadOnly,
      page: 1,
      limit: 100,
    );
    return page.items;
  }

  Future<PaginatedList<AppNotification>> listNotificationsPage({
    bool unreadOnly = false,
    int page = 1,
    int limit = 20,
  }) async {
    try {
      final params = <String, dynamic>{
        'page': page,
        'limit': limit,
        if (unreadOnly) 'unread': true,
      };
      final response = await _dio.get<Map<String, dynamic>>(
        '/notifications',
        queryParameters: params,
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      final meta = response.data?['meta'] as Map<String, dynamic>?;
      final total = (meta?['total'] as num?)?.toInt() ?? list.length;
      final items = list
          .map((e) => AppNotification.fromJson(e as Map<String, dynamic>))
          .toList();
      return PaginatedList<AppNotification>(
        items: items,
        page: page,
        limit: limit,
        total: total,
      );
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

  void setUnreadOnly(bool value) {
    if (state == value) return;
    state = value;
  }
}

final alertsListProvider =
    AsyncNotifierProvider<AlertsListNotifier, List<AppNotification>>(
  AlertsListNotifier.new,
);

class AlertsListNotifier extends AsyncNotifier<List<AppNotification>> {
  static const int _pageSize = 20;
  int _page = 1;
  int _total = 0;
  bool _loadingMore = false;

  bool get hasMore => (state.value?.length ?? 0) < _total;

  Future<List<AppNotification>> _fetchPage(int page) async {
    final unreadOnly = ref.read(alertsUnreadOnlyProvider);
    final repo = ref.read(alertsRepositoryProvider);
    if (repo is RemoteAlertsRepository) {
      final res = await repo.listNotificationsPage(
        unreadOnly: unreadOnly,
        page: page,
        limit: _pageSize,
      );
      _page = res.page;
      _total = res.total;
      return res.items;
    }
    final items = await repo.listNotifications(unreadOnly: unreadOnly);
    _page = 1;
    _total = items.length;
    return items;
  }

  @override
  Future<List<AppNotification>> build() async {
    ref.watch(alertsUnreadOnlyProvider);
    _page = 1;
    _total = 0;
    _loadingMore = false;
    return _fetchPage(1);
  }

  Future<void> loadMore() async {
    if (_loadingMore || !hasMore) return;
    final current = state.value;
    if (current == null) return;
    _loadingMore = true;
    try {
      final next = await _fetchPage(_page + 1);
      state = AsyncData([...current, ...next]);
    } catch (_) {
    } finally {
      _loadingMore = false;
    }
  }
}
