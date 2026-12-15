import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/paginated_list.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/domain/auth_state.dart';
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

@immutable
class UnreadAlertsState {
  const UnreadAlertsState({
    this.unreadCount = 0,
    this.recentUnread = const [],
    this.bannerAlert,
  });

  final int unreadCount;
  final List<AppNotification> recentUnread;
  final AppNotification? bannerAlert;

  UnreadAlertsState copyWith({
    int? unreadCount,
    List<AppNotification>? recentUnread,
    AppNotification? bannerAlert,
    bool clearBanner = false,
  }) {
    return UnreadAlertsState(
      unreadCount: unreadCount ?? this.unreadCount,
      recentUnread: recentUnread ?? this.recentUnread,
      bannerAlert: clearBanner ? null : (bannerAlert ?? this.bannerAlert),
    );
  }
}

final alertsUnreadControllerProvider =
    NotifierProvider<AlertsUnreadController, UnreadAlertsState>(
  AlertsUnreadController.new,
);

class AlertsUnreadController extends Notifier<UnreadAlertsState> {
  Set<String>? _seenIds;
  bool _polling = false;
  Timer? _bannerTimer;

  @override
  UnreadAlertsState build() {
    final status = ref.watch(authControllerProvider.select((s) => s.status));
    ref.onDispose(() {
      _bannerTimer?.cancel();
      _bannerTimer = null;
    });

    if (status != AuthStatus.authenticated) {
      _seenIds = null;
      return const UnreadAlertsState();
    }

    Future.microtask(pollNow);
    return const UnreadAlertsState();
  }

  /// Fetches unread notifications, updates the Home bell badge, and surfaces
  /// an in-app banner for newly arrived notifications after initial baseline load.
  Future<void> pollNow() async {
    if (_polling) return;
    if (ref.read(authControllerProvider).status != AuthStatus.authenticated) {
      return;
    }
    _polling = true;
    try {
      final repo = ref.read(alertsRepositoryProvider);
      late final List<AppNotification> items;
      late final int total;
      if (repo is RemoteAlertsRepository) {
        final page = await repo.listNotificationsPage(
          unreadOnly: true,
          page: 1,
          limit: 20,
        );
        items = page.items;
        total = page.total;
      } else {
        items = await repo.listNotifications(unreadOnly: true);
        total = items.length;
      }

      AppNotification? newlyArrived;
      if (_seenIds == null) {
        _seenIds = items.map((e) => e.id).toSet();
      } else {
        for (final item in items) {
          if (_seenIds!.add(item.id) && newlyArrived == null) {
            newlyArrived = item;
          }
        }
      }

      if (newlyArrived != null) {
        _bannerTimer?.cancel();
        _bannerTimer = Timer(const Duration(seconds: 5), dismissBanner);
      }

      state = state.copyWith(
        unreadCount: total,
        recentUnread: items,
        bannerAlert: newlyArrived,
      );
    } catch (_) {
      // Keep existing badge state on transient offline or mock errors.
    } finally {
      _polling = false;
    }
  }

  Future<void> markRead(String id) async {
    await ref.read(alertsRepositoryProvider).markRead(id);
    final updated = state.recentUnread.where((a) => a.id != id).toList();
    final nextCount =
        state.unreadCount > 0 ? state.unreadCount - 1 : updated.length;
    state = state.copyWith(
      unreadCount: nextCount,
      recentUnread: updated,
      clearBanner: state.bannerAlert?.id == id,
    );
  }

  void dismissBanner() {
    _bannerTimer?.cancel();
    _bannerTimer = null;
    if (state.bannerAlert != null) {
      state = state.copyWith(clearBanner: true);
    }
  }
}
