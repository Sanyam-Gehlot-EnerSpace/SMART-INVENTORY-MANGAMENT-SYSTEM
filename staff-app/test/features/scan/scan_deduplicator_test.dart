import 'package:flutter_test/flutter_test.dart';
import 'package:staff_app/features/scan/domain/scan_deduplicator.dart';

void main() {
  test('ScanDeduplicator suppresses rapid duplicate reads and busy lookups', () {
    var clock = DateTime(2026, 12, 14, 10, 0, 0);
    final dedup = ScanDeduplicator(
      cooldown: const Duration(seconds: 2),
      now: () => clock,
    );

    expect(dedup.shouldAccept('SKU-001'), isTrue);
    expect(dedup.shouldAccept('SKU-001'), isFalse);
    expect(dedup.shouldAccept('SKU-002'), isTrue);
    expect(dedup.shouldAccept('SKU-003', isBusy: true), isFalse);

    clock = clock.add(const Duration(seconds: 3));
    expect(dedup.shouldAccept('SKU-002'), isTrue);
    expect(dedup.shouldAccept('   '), isFalse);
  });
}
