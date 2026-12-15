import 'package:drift/drift.dart';
import 'package:drift_flutter/drift_flutter.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

part 'app_database.g.dart';

class CachedStockItems extends Table {
  TextColumn get itemId => text()();
  TextColumn get locationId => text()();
  TextColumn get sku => text()();
  TextColumn get barcode => text().nullable()();
  TextColumn get itemName => text()();
  TextColumn get locationName => text().nullable()();
  TextColumn get binId => text().nullable()();
  TextColumn get binCode => text().nullable()();
  TextColumn get imageUrl => text().nullable()();
  TextColumn get unitSymbol => text().nullable()();
  RealColumn get onHand => real()();
  RealColumn get reserved => real()();
  RealColumn get available => real()();
  RealColumn get damaged => real()();
  RealColumn get inTransit => real()();
  RealColumn get reorderLevel => real().nullable()();
  TextColumn get health => text()();
  TextColumn get lookupJson => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {itemId, locationId};
}

class FormDrafts extends Table {
  TextColumn get draftKey => text()();
  TextColumn get payloadJson => text()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {draftKey};
}

class RecentScans extends Table {
  TextColumn get itemId => text()();
  TextColumn get scannedCode => text()();
  TextColumn get sku => text()();
  TextColumn get itemName => text()();
  TextColumn get barcode => text().nullable()();
  TextColumn get unitSymbol => text().nullable()();
  DateTimeColumn get scannedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {itemId};
}

@DriftDatabase(tables: [CachedStockItems, FormDrafts, RecentScans])
class AppDatabase extends _$AppDatabase {
  AppDatabase([QueryExecutor? executor])
      : super(executor ?? driftDatabase(name: 'staff_app_db')) {
    if (executor != null) {
      driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
    }
  }

  @override
  int get schemaVersion => 2;

  @override
  MigrationStrategy get migration => MigrationStrategy(
        onCreate: (Migrator m) => m.createAll(),
        onUpgrade: (Migrator m, int from, int to) async {
          if (from < 2) {
            await m.createTable(recentScans);
          }
        },
      );
}

final appDatabaseProvider = Provider<AppDatabase>((ref) {
  final db = AppDatabase();
  ref.onDispose(db.close);
  return db;
});
