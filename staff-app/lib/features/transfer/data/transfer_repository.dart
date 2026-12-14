import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/location.dart';
import '../../../core/network/api_exception.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../items/domain/movement.dart';
import '../../items/domain/stock_line.dart';
import '../domain/transfer.dart';

abstract class TransferRepository {
  Future<List<Location>> listDestinationLocations();
  Future<List<Transfer>> listTransfers({String? locationId, String? direction});
  Future<Transfer> getTransfer(String id);
  Future<Transfer> createTransfer({
    required String fromLocationId,
    required String toLocationId,
    required List<StockLineInput> lines,
    required String idempotencyKey,
  });
  Future<Transfer> receiveTransfer({
    required String transferId,
    required List<Map<String, dynamic>> lines,
    required String idempotencyKey,
  });
  Future<List<Movement>> postBinMove({
    required String locationId,
    required String itemId,
    required String fromBinId,
    required String toBinId,
    required num qty,
    required String idempotencyKey,
  });
}

class RemoteTransferRepository implements TransferRepository {
  RemoteTransferRepository(this._dio);

  final Dio _dio;

  @override
  Future<List<Location>> listDestinationLocations() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/locations',
        queryParameters: const {'purpose': 'destination'},
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => Location.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<Transfer>> listTransfers({
    String? locationId,
    String? direction,
  }) async {
    try {
      final params = <String, dynamic>{};
      if (locationId != null) params['locationId'] = locationId;
      if (direction != null && direction.isNotEmpty) {
        params['direction'] = direction;
      }
      final response = await _dio.get<Map<String, dynamic>>(
        '/transfers',
        queryParameters: params.isNotEmpty ? params : null,
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => Transfer.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<Transfer> getTransfer(String id) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/transfers/$id');
      return Transfer.fromJson(response.data?['data'] as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<Transfer> createTransfer({
    required String fromLocationId,
    required String toLocationId,
    required List<StockLineInput> lines,
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/transfers',
        data: {
          'fromLocationId': fromLocationId,
          'toLocationId': toLocationId,
          'lines': lines
              .map((l) => {'itemId': l.itemId, 'qty': l.qty})
              .toList(),
        },
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );
      return Transfer.fromJson(response.data?['data'] as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<Transfer> receiveTransfer({
    required String transferId,
    required List<Map<String, dynamic>> lines,
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/transfers/$transferId/receive',
        data: {'lines': lines},
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );
      return Transfer.fromJson(response.data?['data'] as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<Movement>> postBinMove({
    required String locationId,
    required String itemId,
    required String fromBinId,
    required String toBinId,
    required num qty,
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/stock/bin-moves',
        data: {
          'locationId': locationId,
          'itemId': itemId,
          'fromBinId': fromBinId,
          'toBinId': toBinId,
          'qty': qty,
        },
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => Movement.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}

final transferRepositoryProvider = Provider<TransferRepository>((ref) {
  return RemoteTransferRepository(ref.watch(dioClientProvider).dio);
});

final destinationLocationsProvider = FutureProvider<List<Location>>((ref) {
  return ref.read(transferRepositoryProvider).listDestinationLocations();
});

class TransferDirectionNotifier extends Notifier<String?> {
  @override
  String? build() => null;

  void setDirection(String? direction) => state = direction;
}

final transferDirectionProvider =
    NotifierProvider<TransferDirectionNotifier, String?>(
  TransferDirectionNotifier.new,
);

final transfersListProvider = FutureProvider<List<Transfer>>((ref) {
  final locId = ref.watch(
    authControllerProvider.select((s) => s.selectedLocation?.id),
  );
  final direction = ref.watch(transferDirectionProvider);
  return ref
      .read(transferRepositoryProvider)
      .listTransfers(locationId: locId, direction: direction);
});
