import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final connectivityStreamProvider = StreamProvider<bool>((ref) async* {
  final connectivity = Connectivity();
  try {
    final initial = await connectivity.checkConnectivity();
    yield _isOfflineResult(initial);
    await for (final results in connectivity.onConnectivityChanged) {
      yield _isOfflineResult(results);
    }
  } catch (_) {
    yield false;
  }
});

bool _isOfflineResult(List<ConnectivityResult> results) {
  return results.isEmpty ||
      results.every((r) => r == ConnectivityResult.none);
}

final isOfflineProvider = Provider<bool>((ref) {
  return ref.watch(connectivityStreamProvider).value ?? false;
});
