import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:staff_app/core/network/api_exception.dart';
import 'package:staff_app/core/network/undo_send_service.dart';

void main() {
  test('UndoSendService holds action until timer, cancels on undo', () async {
    var calls = 0;
    final service = UndoSendService(
      delay: const Duration(milliseconds: 80),
      observeLifecycle: false,
    );

    await service.schedule(
      PendingAction(
        label: 'receipt',
        idempotencyKey: 'key-1',
        onCommit: (_) async => calls++,
      ),
    );

    expect(service.hasPending, isTrue);
    expect(calls, 0);

    service.cancel();
    await Future<void>.delayed(const Duration(milliseconds: 120));
    expect(calls, 0);
    expect(service.hasPending, isFalse);
    service.dispose();
  });

  test('UndoSendService sends immediately on background and keeps key on retry',
      () async {
    final seenKeys = <String>[];
    var shouldFail = true;
    final service = UndoSendService(
      delay: const Duration(seconds: 10),
      observeLifecycle: false,
    );

    await service.schedule(
      PendingAction(
        label: 'issue',
        idempotencyKey: 'fixed-uuid-key',
        onCommit: (key) async {
          seenKeys.add(key);
          if (shouldFail) throw Exception('network');
        },
      ),
    );

    service.didChangeAppLifecycleState(AppLifecycleState.paused);
    await Future<void>.delayed(const Duration(milliseconds: 20));

    expect(seenKeys, ['fixed-uuid-key']);
    expect(service.lastFailed, isNotNull);

    shouldFail = false;
    await service.retryLastFailed();
    expect(seenKeys, ['fixed-uuid-key', 'fixed-uuid-key']);
    expect(service.lastFailed, isNull);
    service.dispose();
  });

  test(
      'UndoSendService reuses key on timeout or unchanged body, rotates key only on server rejection + body change',
      () async {
    final service = UndoSendService(
      delay: const Duration(seconds: 10),
      observeLifecycle: false,
    );

    // 1. Timeout / no response (statusCode == null)
    await service.schedule(
      PendingAction(
        label: 'issue',
        scope: 'stock_out',
        bodyFingerprint: 'B1',
        idempotencyKey: 'K1',
        onCommit: (_) async => throw const ApiException(
          code: 'NETWORK_ERROR',
          message: 'Timeout',
        ),
      ),
    );
    await service.flushNow();

    expect(service.hasNoResponseFailureFor('stock_out'), isTrue);
    expect(service.hasNoResponseFailureFor('stock_in'), isFalse);
    expect(
      service.resolveKey(
        scope: 'stock_out',
        bodyFingerprint: 'B2',
        generateKey: () => 'K2',
      ),
      'K1',
    );

    // 2. Server rejection (statusCode != null)
    await service.schedule(
      PendingAction(
        label: 'issue',
        scope: 'stock_out',
        bodyFingerprint: 'B1',
        idempotencyKey: 'K1',
        onCommit: (_) async => throw const ApiException(
          code: 'INSUFFICIENT_STOCK',
          message: 'Insufficient stock',
          statusCode: 409,
        ),
      ),
    );
    await service.flushNow();

    expect(service.hasNoResponseFailureFor('stock_out'), isFalse);
    expect(
      service.resolveKey(
        scope: 'stock_out',
        bodyFingerprint: 'B1',
        generateKey: () => 'K2',
      ),
      'K1',
    );
    expect(
      service.resolveKey(
        scope: 'stock_out',
        bodyFingerprint: 'B2',
        generateKey: () => 'K2',
      ),
      'K2',
    );
    service.dispose();
  });
}
