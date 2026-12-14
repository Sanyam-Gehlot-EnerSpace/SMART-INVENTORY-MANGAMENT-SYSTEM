import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/toast_pill.dart';
import 'api_exception.dart';

class PendingAction {
  PendingAction({
    required this.label,
    required this.idempotencyKey,
    required this.onCommit,
    this.scope = '',
    this.bodyFingerprint = '',
    this.onSuccess,
    this.onError,
  });

  final String label;
  final String idempotencyKey;
  final String scope;
  final String bodyFingerprint;
  final Future<void> Function(String idempotencyKey) onCommit;
  final VoidCallback? onSuccess;
  final void Function(Object error)? onError;
}

final undoSendServiceProvider = Provider<UndoSendService>((ref) {
  final service = UndoSendService();
  ref.onDispose(service.dispose);
  return service;
});

class UndoSendService extends ChangeNotifier with WidgetsBindingObserver {
  UndoSendService({
    this.delay = const Duration(seconds: 10),
    this.observeLifecycle = true,
  }) {
    if (observeLifecycle) {
      WidgetsBinding.instance.addObserver(this);
    }
  }

  final Duration delay;
  final bool observeLifecycle;

  Timer? _timer;
  PendingAction? _pending;
  PendingAction? _lastFailed;
  Object? _lastFailedError;
  ScaffoldMessengerState? _messenger;
  bool _isSending = false;

  bool get hasPending => _pending != null;
  bool get isSending => _isSending;
  String? get pendingLabel => _pending?.label;
  PendingAction? get lastFailed => _lastFailed;
  Object? get lastFailedError => _lastFailedError;

  static bool isNoResponseError(Object? error) {
    if (error is ApiException) return error.isNoResponse;
    return error != null;
  }

  /// True when the last failure for [scope] had no HTTP response (timeout / network).
  bool hasNoResponseFailureFor(String scope) {
    final failed = _lastFailed;
    if (failed == null || failed.scope != scope) return false;
    return isNoResponseError(_lastFailedError);
  }

  /// Returns a new key only when [scope]'s prior submit was rejected by the server
  /// and [bodyFingerprint] changed; reuses the existing key if unchanged.
  String resolveKey({
    required String scope,
    required String bodyFingerprint,
    required String Function() generateKey,
  }) {
    final failed = _lastFailed;
    final err = _lastFailedError;
    if (failed != null && failed.scope == scope) {
      if (isNoResponseError(err)) {
        return failed.idempotencyKey;
      }
      if (failed.bodyFingerprint == bodyFingerprint) {
        return failed.idempotencyKey;
      }
    }
    return generateKey();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.detached) {
      unawaited(flushNow());
    }
  }

  Future<void> schedule(
    PendingAction action, {
    ScaffoldMessengerState? messenger,
  }) async {
    if (_pending != null) {
      await flushNow();
    }

    _lastFailed = null;
    _lastFailedError = null;
    _pending = action;
    _messenger = messenger;
    _timer?.cancel();
    _timer = Timer(delay, () => unawaited(flushNow()));
    notifyListeners();

    if (messenger != null) {
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(
        SnackBar(
          backgroundColor: Colors.transparent,
          elevation: 0,
          behavior: SnackBarBehavior.floating,
          duration: delay,
          content: ToastPill(
            message: 'Sending ${action.label} in ${delay.inSeconds}s…',
            actionLabel: 'Undo',
            onAction: () {
              cancel();
              messenger.hideCurrentSnackBar();
            },
          ),
        ),
      );
    }
  }

  void cancel() {
    _timer?.cancel();
    _timer = null;
    _pending = null;
    notifyListeners();
  }

  Future<void> flushNow() async {
    final action = _pending;
    if (action == null || _isSending) return;

    _timer?.cancel();
    _timer = null;
    _pending = null;
    _messenger?.hideCurrentSnackBar();
    _messenger = null;
    _isSending = true;
    notifyListeners();

    try {
      await action.onCommit(action.idempotencyKey);
      _lastFailed = null;
      _lastFailedError = null;
      action.onSuccess?.call();
    } catch (e) {
      _lastFailed = action;
      _lastFailedError = e;
      action.onError?.call(e);
    } finally {
      _isSending = false;
      notifyListeners();
    }
  }

  Future<void> retryLastFailed() async {
    final action = _lastFailed;
    if (action == null || _isSending) return;

    _isSending = true;
    notifyListeners();
    try {
      await action.onCommit(action.idempotencyKey);
      _lastFailed = null;
      _lastFailedError = null;
      action.onSuccess?.call();
    } catch (e) {
      _lastFailedError = e;
      action.onError?.call(e);
    } finally {
      _isSending = false;
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    if (observeLifecycle) {
      WidgetsBinding.instance.removeObserver(this);
    }
    super.dispose();
  }
}
