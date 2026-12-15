import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/storage/app_database.dart';
import '../../items/domain/stock_level.dart';

class RecentScanEntry {
  const RecentScanEntry({
    required this.itemId,
    required this.scannedCode,
    required this.sku,
    required this.itemName,
    this.barcode,
    this.unitSymbol,
    required this.scannedAt,
  });

  final String itemId;
  final String scannedCode;
  final String sku;
  final String itemName;
  final String? barcode;
  final String? unitSymbol;
  final DateTime scannedAt;
}

class RecentScansRepository {
  RecentScansRepository(this._db);

  static const int maxHistory = 15;
  final AppDatabase _db;

  Future<void> recordScan(
    ItemLookupResult lookup, {
    required String scannedCode,
  }) async {
    final unitSymbol = lookup.stock
        .map((s) => s.unitSymbol)
        .whereType<String>()
        .firstOrNull;
    await _db.into(_db.recentScans).insertOnConflictUpdate(
          RecentScansCompanion.insert(
            itemId: lookup.item.id,
            scannedCode: scannedCode,
            sku: lookup.item.sku,
            itemName: lookup.item.name,
            barcode: Value(lookup.item.barcode),
            unitSymbol: Value(unitSymbol),
            scannedAt: DateTime.now(),
          ),
        );

    final all = await (_db.select(_db.recentScans)
          ..orderBy([(t) => OrderingTerm.desc(t.scannedAt)]))
        .get();
    if (all.length > maxHistory) {
      final staleIds = all.skip(maxHistory).map((r) => r.itemId).toList();
      await (_db.delete(_db.recentScans)
            ..where((t) => t.itemId.isIn(staleIds)))
          .go();
    }
  }

  Future<List<RecentScanEntry>> listRecent({int limit = maxHistory}) async {
    final rows = await (_db.select(_db.recentScans)
          ..orderBy([(t) => OrderingTerm.desc(t.scannedAt)])
          ..limit(limit))
        .get();
    return rows
        .map(
          (r) => RecentScanEntry(
            itemId: r.itemId,
            scannedCode: r.scannedCode,
            sku: r.sku,
            itemName: r.itemName,
            barcode: r.barcode,
            unitSymbol: r.unitSymbol,
            scannedAt: r.scannedAt,
          ),
        )
        .toList();
  }

  Future<void> clearAll() async {
    await _db.delete(_db.recentScans).go();
  }
}

final recentScansRepositoryProvider = Provider<RecentScansRepository>((ref) {
  return RecentScansRepository(ref.watch(appDatabaseProvider));
});
