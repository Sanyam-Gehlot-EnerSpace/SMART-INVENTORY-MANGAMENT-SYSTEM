import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app_database.dart';

class DraftRepository {
  DraftRepository(this._db);

  final AppDatabase _db;

  Future<void> saveDraft(String key, Map<String, dynamic> payload) async {
    await _db.into(_db.formDrafts).insertOnConflictUpdate(
          FormDraftsCompanion.insert(
            draftKey: key,
            payloadJson: jsonEncode(payload),
            updatedAt: DateTime.now(),
          ),
        );
  }

  Future<Map<String, dynamic>?> loadDraft(String key) async {
    final row = await (_db.select(_db.formDrafts)
          ..where((t) => t.draftKey.equals(key)))
        .getSingleOrNull();
    if (row == null) return null;
    final decoded = jsonDecode(row.payloadJson);
    return decoded is Map<String, dynamic> ? decoded : null;
  }

  Future<void> clearDraft(String key) async {
    await (_db.delete(_db.formDrafts)..where((t) => t.draftKey.equals(key)))
        .go();
  }
}

final draftRepositoryProvider = Provider<DraftRepository>((ref) {
  return DraftRepository(ref.watch(appDatabaseProvider));
});
