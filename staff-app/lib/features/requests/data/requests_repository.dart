import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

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
    try {
      final params = <String, dynamic>{};
      if (status != null) params['status'] = status;
      if (type != null) params['type'] = type;
      final response = await _dio.get<Map<String, dynamic>>(
        '/requests',
        queryParameters: params,
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => InventoryRequest.fromJson(e as Map<String, dynamic>))
          .toList();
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
    try {
      final response =
          await _dio.get<Map<String, dynamic>>('/stock/movements');
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => Movement.fromJson(e as Map<String, dynamic>))
          .toList();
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

final myRequestsProvider = FutureProvider<List<InventoryRequest>>((ref) {
  return ref.read(requestsRepositoryProvider).listRequests();
});

final myActivityProvider = FutureProvider<List<Movement>>((ref) {
  return ref.read(requestsRepositoryProvider).listMyMovements();
});
