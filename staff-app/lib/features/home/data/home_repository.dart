import 'package:dio/dio.dart';

import '../../../core/network/api_exception.dart';
import '../../alerts/domain/app_notification.dart';
import '../../requests/domain/inventory_request.dart';
import '../../tasks/domain/task_item.dart';
import '../domain/home_data.dart';

abstract class HomeRepository {
  Future<HomeData> loadHome();
}

class RemoteHomeRepository implements HomeRepository {
  RemoteHomeRepository(this._dio);

  final Dio _dio;

  @override
  Future<HomeData> loadHome() async {
    try {
      final results = await Future.wait([
        _dio.get<Map<String, dynamic>>('/tasks/my'),
        _dio.get<Map<String, dynamic>>(
          '/notifications',
          queryParameters: const {'unread': true},
        ),
        _dio.get<Map<String, dynamic>>(
          '/requests',
          queryParameters: const {'limit': 5},
        ),
      ]);

      final tasksList = results[0].data?['data'] as List<dynamic>? ?? const [];
      final alertsList = results[1].data?['data'] as List<dynamic>? ?? const [];
      final requestsList =
          results[2].data?['data'] as List<dynamic>? ?? const [];

      return HomeData(
        tasks: tasksList
            .map((e) => TaskItem.fromJson(e as Map<String, dynamic>))
            .toList(),
        alerts: alertsList
            .map((e) => AppNotification.fromJson(e as Map<String, dynamic>))
            .toList(),
        requests: requestsList
            .map((e) => InventoryRequest.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}
