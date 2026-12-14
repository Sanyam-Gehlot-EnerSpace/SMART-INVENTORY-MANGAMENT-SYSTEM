import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/master_data.dart';
import '../../../core/storage/stock_cache_repository.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/items_repository.dart';
import '../domain/movement.dart';
import '../domain/stock_level.dart';

final itemsRepositoryProvider = Provider<ItemsRepository>((ref) {
  final dio = ref.watch(dioClientProvider).dio;
  final cache = ref.watch(stockCacheRepositoryProvider);
  return RemoteItemsRepository(dio, cache: cache);
});

class InventoryQueryState {
  const InventoryQueryState({
    this.query = '',
    this.health,
    this.categoryId,
  });

  final String query;
  final StockHealth? health;
  final String? categoryId;

  InventoryQueryState copyWith({
    String? query,
    StockHealth? health,
    bool clearHealth = false,
    String? categoryId,
    bool clearCategory = false,
  }) {
    return InventoryQueryState(
      query: query ?? this.query,
      health: clearHealth ? null : (health ?? this.health),
      categoryId: clearCategory ? null : (categoryId ?? this.categoryId),
    );
  }
}

final inventoryQueryProvider =
    NotifierProvider<InventoryQueryNotifier, InventoryQueryState>(
  InventoryQueryNotifier.new,
);

class InventoryQueryNotifier extends Notifier<InventoryQueryState> {
  @override
  InventoryQueryState build() => const InventoryQueryState();

  void setQuery(String query) {
    if (state.query == query) return;
    state = state.copyWith(query: query);
  }

  void setHealth(StockHealth? health) {
    if (state.health == health) return;
    if (health == null) {
      state = state.copyWith(clearHealth: true);
    } else {
      state = state.copyWith(health: health);
    }
  }

  void setCategory(String? categoryId) {
    if (state.categoryId == categoryId) return;
    if (categoryId == null) {
      state = state.copyWith(clearCategory: true);
    } else {
      state = state.copyWith(categoryId: categoryId);
    }
  }

  void reset() {
    state = const InventoryQueryState();
  }
}

final categoriesProvider = FutureProvider<List<Category>>((ref) async {
  try {
    return await ref.read(itemsRepositoryProvider).listCategories();
  } catch (_) {
    return const [];
  }
});

final inventoryStockProvider =
    AsyncNotifierProvider<InventoryStockNotifier, List<StockLevel>>(
  InventoryStockNotifier.new,
);

class InventoryStockNotifier extends AsyncNotifier<List<StockLevel>> {
  static const int _pageSize = 20;

  int _page = 1;
  int _total = 0;
  bool _loadingMore = false;

  bool get hasMore => (state.value?.length ?? 0) < _total;
  bool get isLoadingMore => _loadingMore;

  Future<List<StockLevel>> _fetchPage(int page) async {
    final locationId = ref.read(authControllerProvider).selectedLocation?.id;
    final filter = ref.read(inventoryQueryProvider);
    final repo = ref.read(itemsRepositoryProvider);

    if (repo is RemoteItemsRepository) {
      final res = await repo.listStockPage(
        locationId: locationId,
        categoryId: filter.categoryId,
        query: filter.query,
        health: filter.health,
        page: page,
        limit: _pageSize,
      );
      _page = res.page;
      _total = res.total;
      return res.items;
    }

    final items = await repo.listStock(
      locationId: locationId,
      categoryId: filter.categoryId,
      query: filter.query,
      health: filter.health,
    );
    _page = 1;
    _total = items.length;
    return items;
  }

  @override
  Future<List<StockLevel>> build() async {
    ref.watch(authControllerProvider.select((s) => s.selectedLocation?.id));
    ref.watch(inventoryQueryProvider);
    _page = 1;
    _total = 0;
    _loadingMore = false;
    return _fetchPage(1);
  }

  Future<void> refresh() async {
    _page = 1;
    _total = 0;
    _loadingMore = false;
    state = const AsyncLoading();
    state = await AsyncValue.guard(() => _fetchPage(1));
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
      // Preserve loaded rows when background load-more fails.
    } finally {
      _loadingMore = false;
    }
  }
}

final itemMovementsProvider =
    FutureProvider.family<List<Movement>, String>((ref, itemId) {
  return ref.read(itemsRepositoryProvider).listItemMovements(itemId);
});
