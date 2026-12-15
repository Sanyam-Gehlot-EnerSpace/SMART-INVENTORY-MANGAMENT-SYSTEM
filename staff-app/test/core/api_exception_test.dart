import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:staff_app/core/network/api_exception.dart';

void main() {
  test('ApiException.fieldErrors parses backend error details map cleanly', () {
    final dioErr = DioException(
      requestOptions: RequestOptions(path: '/stock/in'),
      response: Response(
        requestOptions: RequestOptions(path: '/stock/in'),
        statusCode: 400,
        data: {
          'error': {
            'code': 'VALIDATION_ERROR',
            'message': 'Validation failed',
            'details': [
              {'field': 'lines.0.qty', 'message': 'Maximum 3 decimal places allowed'},
              {'field': 'sku', 'message': 'SKU already exists'},
              {'message': 'Ignored detail without field'},
            ],
          },
        },
      ),
    );

    final parsed = ApiException.fromDioException(dioErr);
    expect(parsed.code, 'VALIDATION_ERROR');
    expect(parsed.fieldErrors, {
      'lines.0.qty': 'Maximum 3 decimal places allowed',
      'sku': 'SKU already exists',
    });
  });
}
