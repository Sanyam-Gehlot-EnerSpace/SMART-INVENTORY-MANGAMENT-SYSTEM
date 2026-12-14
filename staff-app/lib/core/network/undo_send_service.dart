import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/toast_pill.dart';

class PendingAction {
  PendingAction({
    required this.label,
    required this.idempotencyKey,
    required this.onCommit,
    this.onSuccess,
    this.onError,
  });

  final String label;
  final String idempotencyKey;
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
  bool _isSending = false;

  bool get hasPending => _pending != null;
  bool get isSending => _isSending;
  String? get pendingLabel => _pending?.label;
  PendingAction? get lastFailed => _lastFailed;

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
    _pending = action;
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
    _isSending = true;
    notifyListeners();

    try {
      await action.onCommit(action.idempotencyKey);
      _lastFailed = null;
      action.onSuccess?.call();
    } catch (e) {
      _lastFailed = action;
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
      action.onSuccess?.call();
    } catch (e) {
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
