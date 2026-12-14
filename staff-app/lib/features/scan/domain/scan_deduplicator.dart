class ScanDeduplicator {
  ScanDeduplicator({
    this.cooldown = const Duration(seconds: 2),
    DateTime Function()? now,
  }) : _now = now ?? DateTime.now;

  final Duration cooldown;
  final DateTime Function() _now;

  String? _lastCode;
  DateTime? _lastAcceptedAt;

  bool shouldAccept(String rawCode, {bool isBusy = false}) {
    if (isBusy) return false;
    final code = rawCode.trim();
    if (code.isEmpty) return false;

    final current = _now();
    if (_lastCode == code &&
        _lastAcceptedAt != null &&
        current.difference(_lastAcceptedAt!) < cooldown) {
      return false;
    }

    _lastCode = code;
    _lastAcceptedAt = current;
    return true;
  }

  void reset() {
    _lastCode = null;
    _lastAcceptedAt = null;
  }
}
