import 'dart:convert';

import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/items/domain/stock_level.dart';
import 'app_database.dart';

class StockCacheRepository {
  StockCacheRepository(this._db);

  final AppDatabase _db;

  Future<void> cacheStockLevels(List<StockLevel> levels) async {
    final now = DateTime.now();
    await _db.batch((batch) {
      batch.insertAllOnConflictUpdate(
        _db.cachedStockItems,
        levels
            .map(
              (s) => CachedStockItemsCompanion.insert(
                itemId: s.itemId,
                locationId: s.locationId,
                sku: s.sku,
                itemName: s.itemName,
                locationName: Value(s.locationName),
                binId: Value(s.binId),
                binCode: Value(s.binCode),
                imageUrl: Value(s.imageUrl),
                unitSymbol: Value(s.unitSymbol),
                onHand: s.onHand.toDouble(),
                reserved: s.reserved.toDouble(),
                available: s.available.toDouble(),
                damaged: s.damaged.toDouble(),
                inTransit: s.inTransit.toDouble(),
                reorderLevel: Value(s.reorderLevel?.toDouble()),
                health: s.health.value,
                updatedAt: now,
              ),
            )
            .toList(),
      );
    });
  }

  Future<List<StockLevel>> getCachedStockLevels({
    String? locationId,
    String? query,
    StockHealth? health,
  }) async {
    final q = _db.select(_db.cachedStockItems);
    if (locationId != null && locationId.isNotEmpty) {
      q.where((t) => t.locationId.equals(locationId));
    }
    if (health != null) {
      q.where((t) => t.health.equals(health.value));
    }
    final rows = await q.get();
    final filter = query?.trim().toLowerCase() ?? '';
    return rows
        .where(
          (r) =>
              filter.isEmpty ||
              r.itemName.toLowerCase().contains(filter) ||
              r.sku.toLowerCase().contains(filter) ||
              (r.barcode?.toLowerCase().contains(filter) ?? false),
        )
        .map(
          (r) => StockLevel(
            itemId: r.itemId,
            itemName: r.itemName,
            sku: r.sku,
            locationId: r.locationId,
            locationName: r.locationName,
            binId: r.binId,
            binCode: r.binCode,
            imageUrl: r.imageUrl,
            unitSymbol: r.unitSymbol,
            onHand: r.onHand,
            reserved: r.reserved,
            available: r.available,
            damaged: r.damaged,
            inTransit: r.inTransit,
            reorderLevel: r.reorderLevel,
            health: StockHealth.fromString(r.health),
          ),
        )
        .toList();
  }

  Future<void> cacheLookup(ItemLookupResult result, Map<String, dynamic> rawJson) async {
    final now = DateTime.now();
    final encoded = jsonEncode(rawJson);
    await _db.batch((batch) {
      for (final s in result.stock) {
        batch.insert(
          _db.cachedStockItems,
          CachedStockItemsCompanion.insert(
            itemId: s.itemId,
            locationId: s.locationId,
            sku: s.sku,
            barcode: Value(result.item.barcode),
            itemName: s.itemName,
            locationName: Value(s.locationName),
            binId: Value(s.binId),
            binCode: Value(s.binCode),
            imageUrl: Value(s.imageUrl ?? result.item.imageUrl),
            unitSymbol: Value(s.unitSymbol),
            onHand: s.onHand.toDouble(),
            reserved: s.reserved.toDouble(),
            available: s.available.toDouble(),
            damaged: s.damaged.toDouble(),
            inTransit: s.inTransit.toDouble(),
            reorderLevel: Value(s.reorderLevel?.toDouble()),
            health: s.health.value,
            lookupJson: Value(encoded),
            updatedAt: now,
          ),
          mode: InsertMode.insertOrReplace,
        );
      }
    });
  }

  Future<ItemLookupResult?> getCachedLookupByCode(String code) async {
    final normalized = code.trim();
    final rows = await (_db.select(_db.cachedStockItems)
          ..where(
            (t) => t.sku.equals(normalized) | t.barcode.equals(normalized),
          ))
        .get();
    for (final row in rows) {
      if (row.lookupJson != null) {
        final decoded = jsonDecode(row.lookupJson!);
        if (decoded is Map<String, dynamic>) {
          return ItemLookupResult.fromJson(decoded);
        }
      }
    }
    return null;
  }
}

final stockCacheRepositoryProvider = Provider<StockCacheRepository>((ref) {
  return StockCacheRepository(ref.watch(appDatabaseProvider));
});
