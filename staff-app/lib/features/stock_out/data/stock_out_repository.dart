import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../items/domain/movement.dart';
import '../../items/domain/stock_line.dart';

enum IssuePurpose {
  sale('SALE'),
  internal('INTERNAL'),
  sample('SAMPLE'),
  other('OTHER');

  const IssuePurpose(this.value);
  final String value;
}

abstract class StockOutRepository {
  Future<List<Movement>> postStockOut({
    required String locationId,
    required List<StockLineInput> lines,
    required IssuePurpose purpose,
    String? reasonCode,
    String? note,
    required String idempotencyKey,
  });
}

class RemoteStockOutRepository implements StockOutRepository {
  RemoteStockOutRepository(this._dio);

  final Dio _dio;

  @override
  Future<List<Movement>> postStockOut({
    required String locationId,
    required List<StockLineInput> lines,
    required IssuePurpose purpose,
    String? reasonCode,
    String? note,
    required String idempotencyKey,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/stock/out',
        data: {
          'locationId': locationId,
          'lines': lines.map((l) => l.toJson()).toList(),
          'purpose': purpose.value,
          if (reasonCode != null && reasonCode.isNotEmpty)
            'reasonCode': reasonCode,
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

final stockOutRepositoryProvider = Provider<StockOutRepository>((ref) {
  return RemoteStockOutRepository(ref.watch(dioClientProvider).dio);
});
