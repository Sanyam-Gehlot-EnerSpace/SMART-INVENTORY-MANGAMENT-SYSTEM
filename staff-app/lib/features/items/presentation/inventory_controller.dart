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
    state = state.copyWith(query: query);
  }

  void setHealth(StockHealth? health) {
    if (health == null) {
      state = state.copyWith(clearHealth: true);
    } else {
      state = state.copyWith(health: health);
    }
  }

  void setCategory(String? categoryId) {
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
  @override
  Future<List<StockLevel>> build() {
    final locationId = ref.watch(
      authControllerProvider.select((s) => s.selectedLocation?.id),
    );
    final filter = ref.watch(inventoryQueryProvider);
    return ref.read(itemsRepositoryProvider).listStock(
          locationId: locationId,
          categoryId: filter.categoryId,
          query: filter.query,
          health: filter.health,
        );
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    final locationId =
        ref.read(authControllerProvider).selectedLocation?.id;
    final filter = ref.read(inventoryQueryProvider);
    state = await AsyncValue.guard(
      () => ref.read(itemsRepositoryProvider).listStock(
            locationId: locationId,
            categoryId: filter.categoryId,
            query: filter.query,
            health: filter.health,
          ),
    );
  }
}

final itemMovementsProvider =
    FutureProvider.family<List<Movement>, String>((ref, itemId) {
  return ref.read(itemsRepositoryProvider).listItemMovements(itemId);
});
