import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/paginated_list.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../items/domain/movement.dart';
import '../domain/inventory_request.dart';

class UnitModel {
  const UnitModel({
    required this.id,
    required this.name,
    required this.symbol,
  });

  final String id;
  final String name;
  final String symbol;

  factory UnitModel.fromJson(Map<String, dynamic> json) {
    return UnitModel(
      id: json['id'] as String,
      name: json['name'] as String,
      symbol: json['symbol'] as String,
    );
  }
}

abstract class RequestsRepository {
  Future<String> uploadPhoto(String filePath);
  Future<List<UnitModel>> listUnits();
  Future<List<InventoryRequest>> listRequests({String? status, String? type});
  Future<InventoryRequest> getRequest(String id);
  Future<InventoryRequest> createRequest({
    required String type,
    required String locationId,
    String? itemId,
    String? binId,
    num? qtyDelta,
    String? reasonCode,
    String? note,
    List<String> photoUrls = const [],
    NewItemDraft? newItem,
    required String idempotencyKey,
  });
  Future<InventoryRequest> resubmitRequest(
    String id, {
    required String type,
    required String locationId,
    String? itemId,
    String? binId,
    num? qtyDelta,
    String? reasonCode,
    String? note,
    List<String> photoUrls = const [],
    NewItemDraft? newItem,
  });
  Future<InventoryRequest> cancelRequest(
    String id, {
    required String idempotencyKey,
  });
  Future<Movement> postDirectAdjustment({
    required String locationId,
    required String itemId,
    String? binId,
    required num qtyDelta,
    required String reasonCode,
    String? note,
    required String idempotencyKey,
  });
  Future<List<Movement>> listMyMovements();
}

class RemoteRequestsRepository implements RequestsRepository {
  RemoteRequestsRepository(this._dio);

  final Dio _dio;

  @override
  Future<String> uploadPhoto(String filePath) async {
    try {
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(filePath),
      });
      final response = await _dio.post<Map<String, dynamic>>(
        '/uploads',
        data: formData,
      );
      final data = response.data?['data'] as Map<String, dynamic>;
      return data['url'] as String;
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<UnitModel>> listUnits() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/units');
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => UnitModel.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<InventoryRequest>> listRequests({
    String? status,
    String? type,
  }) async {
    final page = await listRequestsPage(
      status: status,
      type: type,
      page: 1,
      limit: 100,
    );
    return page.items;
  }

  Future<PaginatedList<InventoryRequest>> listRequestsPage({
    String? status,
    String? type,
    int page = 1,
    int limit = 20,
  }) async {
    try {
      final params = <String, dynamic>{
        'page': page,
        'limit': limit,
      };
      if (status != null) params['status'] = status;
      if (type != null) params['type'] = type;
      final response = await _dio.get<Map<String, dynamic>>(
        '/requests',
        queryParameters: params,
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      final meta = response.data?['meta'] as Map<String, dynamic>?;
      final total = (meta?['total'] as num?)?.toInt() ?? list.length;
      final items = list
          .map((e) => InventoryRequest.fromJson(e as Map<String, dynamic>))
          .toList();
      return PaginatedList<InventoryRequest>(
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
  Future<InventoryRequest> getRequest(String id) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/requests/$id');
      return InventoryRequest.fromJson(
        response.data?['data'] as Map<String, dynamic>,
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<InventoryRequest> createRequest({
    required String type,
    required String locationId,
    String? itemId,
    String? binId,
    num? qtyDelta,
    String? reasonCode,
    String? note,
    List<String> photoUrls = const [],
    NewItemDraft? newItem,
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/requests',
        data: _requestPayload(
          type: type,
          locationId: locationId,
          itemId: itemId,
          binId: binId,
          qtyDelta: qtyDelta,
          reasonCode: reasonCode,
          note: note,
          photoUrls: photoUrls,
          newItem: newItem,
        ),
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );
      return InventoryRequest.fromJson(
        response.data?['data'] as Map<String, dynamic>,
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<InventoryRequest> resubmitRequest(
    String id, {
    required String type,
    required String locationId,
    String? itemId,
    String? binId,
    num? qtyDelta,
    String? reasonCode,
    String? note,
    List<String> photoUrls = const [],
    NewItemDraft? newItem,
  }) async {
    try {
      final response = await _dio.put<Map<String, dynamic>>(
        '/requests/$id',
        data: _requestPayload(
          type: type,
          locationId: locationId,
          itemId: itemId,
          binId: binId,
          qtyDelta: qtyDelta,
          reasonCode: reasonCode,
          note: note,
          photoUrls: photoUrls,
          newItem: newItem,
        ),
      );
      return InventoryRequest.fromJson(
        response.data?['data'] as Map<String, dynamic>,
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<InventoryRequest> cancelRequest(
    String id, {
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/requests/$id/cancel',
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );
      return InventoryRequest.fromJson(
        response.data?['data'] as Map<String, dynamic>,
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<Movement> postDirectAdjustment({
    required String locationId,
    required String itemId,
    String? binId,
    required num qtyDelta,
    required String reasonCode,
    String? note,
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/stock/adjustments',
        data: {
          'locationId': locationId,
          'itemId': itemId,
          if (binId != null && binId.isNotEmpty) 'binId': binId,
          'qtyDelta': qtyDelta,
          'reasonCode': reasonCode,
          if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
        },
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );
      return Movement.fromJson(
        response.data?['data'] as Map<String, dynamic>,
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<Movement>> listMyMovements() async {
    final page = await listMyMovementsPage(page: 1, limit: 100);
    return page.items;
  }

  Future<PaginatedList<Movement>> listMyMovementsPage({
    int page = 1,
    int limit = 20,
  }) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/stock/movements',
        queryParameters: {'page': page, 'limit': limit},
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      final meta = response.data?['meta'] as Map<String, dynamic>?;
      final total = (meta?['total'] as num?)?.toInt() ?? list.length;
      final items = list
          .map((e) => Movement.fromJson(e as Map<String, dynamic>))
          .toList();
      return PaginatedList<Movement>(
        items: items,
        page: page,
        limit: limit,
        total: total,
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  Map<String, dynamic> _requestPayload({
    required String type,
    required String locationId,
    String? itemId,
    String? binId,
    num? qtyDelta,
    String? reasonCode,
    String? note,
    required List<String> photoUrls,
    NewItemDraft? newItem,
  }) {
    return {
      'type': type,
      'locationId': locationId,
      if (itemId != null && itemId.isNotEmpty) 'itemId': itemId,
      if (binId != null && binId.isNotEmpty) 'binId': binId,
      'qtyDelta': ?qtyDelta,
      if (reasonCode != null && reasonCode.isNotEmpty) 'reasonCode': reasonCode,
      if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      if (photoUrls.isNotEmpty) 'photoUrls': photoUrls,
      if (newItem != null) 'newItem': newItem.toJson(),
    };
  }
}

final requestsRepositoryProvider = Provider<RequestsRepository>((ref) {
  return RemoteRequestsRepository(ref.watch(dioClientProvider).dio);
});

final myRequestsProvider =
    AsyncNotifierProvider<MyRequestsNotifier, List<InventoryRequest>>(
  MyRequestsNotifier.new,
);

class MyRequestsNotifier extends AsyncNotifier<List<InventoryRequest>> {
  static const int _pageSize = 20;
  int _page = 1;
  int _total = 0;
  bool _loadingMore = false;

  bool get hasMore => (state.value?.length ?? 0) < _total;

  Future<List<InventoryRequest>> _fetchPage(int page) async {
    final repo = ref.read(requestsRepositoryProvider);
    if (repo is RemoteRequestsRepository) {
      final res = await repo.listRequestsPage(page: page, limit: _pageSize);
      _page = res.page;
      _total = res.total;
      return res.items;
    }
    final items = await repo.listRequests();
    _page = 1;
    _total = items.length;
    return items;
  }

  @override
  Future<List<InventoryRequest>> build() async {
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

final myActivityProvider =
    AsyncNotifierProvider<MyActivityNotifier, List<Movement>>(
  MyActivityNotifier.new,
);

class MyActivityNotifier extends AsyncNotifier<List<Movement>> {
  static const int _pageSize = 20;
  int _page = 1;
  int _total = 0;
  bool _loadingMore = false;

  bool get hasMore => (state.value?.length ?? 0) < _total;

  Future<List<Movement>> _fetchPage(int page) async {
    final repo = ref.read(requestsRepositoryProvider);
    if (repo is RemoteRequestsRepository) {
      final res = await repo.listMyMovementsPage(page: page, limit: _pageSize);
      _page = res.page;
      _total = res.total;
      return res.items;
    }
    final items = await repo.listMyMovements();
    _page = 1;
    _total = items.length;
    return items;
  }

  @override
  Future<List<Movement>> build() async {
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
