import 'package:dio/dio.dart';

import '../../../core/models/master_data.dart';
import '../../../core/models/paginated_list.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/storage/stock_cache_repository.dart';
import '../domain/item.dart';
import '../domain/movement.dart';
import '../domain/stock_level.dart';

abstract class ItemsRepository {
  Future<List<StockLevel>> listStock({
    String? locationId,
    String? categoryId,
    String? query,
    StockHealth? health,
  });

  Future<List<Category>> listCategories();

  Future<List<Bin>> listBins(String locationId);

  Future<AppSettings> getSettings();

  Future<ItemLookupResult> lookupByCode(String code);

  Future<Item> getItem(String id);

  Future<List<Movement>> listItemMovements(String itemId);
}

class RemoteItemsRepository implements ItemsRepository {
  RemoteItemsRepository(this._dio, {this.cache});

  final Dio _dio;
  final StockCacheRepository? cache;

  @override
  Future<List<StockLevel>> listStock({
    String? locationId,
    String? categoryId,
    String? query,
    StockHealth? health,
  }) async {
    final page = await listStockPage(
      locationId: locationId,
      categoryId: categoryId,
      query: query,
      health: health,
      page: 1,
      limit: 100,
    );
    return page.items;
  }

  Future<PaginatedList<StockLevel>> listStockPage({
    String? locationId,
    String? categoryId,
    String? query,
    StockHealth? health,
    int page = 1,
    int limit = 20,
  }) async {
    try {
      final params = <String, dynamic>{
        'page': page,
        'limit': limit,
      };
      if (locationId != null && locationId.isNotEmpty) {
        params['locationId'] = locationId;
      }
      if (categoryId != null && categoryId.isNotEmpty) {
        params['categoryId'] = categoryId;
      }
      if (query != null && query.trim().isNotEmpty) {
        params['q'] = query.trim();
      }
      if (health != null) {
        params['health'] = health.value;
      }

      final response = await _dio.get<Map<String, dynamic>>(
        '/stock',
        queryParameters: params,
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      final meta = response.data?['meta'] as Map<String, dynamic>?;
      final total = (meta?['total'] as num?)?.toInt() ?? list.length;
      final levels = list
          .map((e) => StockLevel.fromJson(e as Map<String, dynamic>))
          .toList();
      if (page == 1 &&
          cache != null &&
          categoryId == null &&
          (query == null || query.trim().isEmpty) &&
          health == null) {
        await cache!.cacheStockLevels(levels);
      }
      return PaginatedList<StockLevel>(
        items: levels,
        page: page,
        limit: limit,
        total: total,
      );
    } on DioException catch (e) {
      final apiErr = ApiException.fromDioException(e);
      if (page == 1 && apiErr.code == 'NETWORK_ERROR' && cache != null) {
        final cached = await cache!.getCachedStockLevels(
          locationId: locationId,
          query: query,
          health: health,
        );
        if (cached.isNotEmpty) {
          return PaginatedList<StockLevel>(
            items: cached,
            page: 1,
            limit: cached.length,
            total: cached.length,
          );
        }
      }
      throw apiErr;
    }
  }

  @override
  Future<List<Category>> listCategories() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/categories');
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => Category.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<Bin>> listBins(String locationId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/locations/$locationId/bins',
      );
      final list = response.data?['data'] as List<dynamic>? ?? const [];
      return list
          .map((e) => Bin.fromJson(e as Map<String, dynamic>))
          .toList();
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<AppSettings> getSettings() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/settings');
      final data = response.data?['data'] as Map<String, dynamic>;
      return AppSettings.fromJson(data);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<ItemLookupResult> lookupByCode(String code) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/items/lookup',
        queryParameters: {'code': code.trim()},
      );
      final data = response.data?['data'] as Map<String, dynamic>;
      final result = ItemLookupResult.fromJson(data);
      await cache?.cacheLookup(result, data);
      return result;
    } on DioException catch (e) {
      final apiErr = ApiException.fromDioException(e);
      if (apiErr.code == 'NETWORK_ERROR' && cache != null) {
        final cached = await cache!.getCachedLookupByCode(code);
        if (cached != null) return cached;
      }
      throw apiErr;
    }
  }

  @override
  Future<Item> getItem(String id) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/items/$id');
      return Item.fromJson(response.data?['data'] as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  @override
  Future<List<Movement>> listItemMovements(String itemId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/stock/movements',
        queryParameters: {'itemId': itemId},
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
