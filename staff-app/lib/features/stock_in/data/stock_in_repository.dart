import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../items/domain/movement.dart';
import '../../items/domain/stock_line.dart';

abstract class StockInRepository {
  Future<List<Movement>> postStockIn({
    required String locationId,
    required List<StockLineInput> lines,
    String? note,
    required String idempotencyKey,
  });
}

class RemoteStockInRepository implements StockInRepository {
  RemoteStockInRepository(this._dio);

  final Dio _dio;

  @override
  Future<List<Movement>> postStockIn({
    required String locationId,
    required List<StockLineInput> lines,
    String? note,
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/stock/in',
        data: {
          'locationId': locationId,
          'lines': lines.map((l) => l.toJson()).toList(),
          if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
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

final stockInRepositoryProvider = Provider<StockInRepository>((ref) {
  return RemoteStockInRepository(ref.watch(dioClientProvider).dio);
});
