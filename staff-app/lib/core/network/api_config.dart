import 'package:flutter/foundation.dart';

class ApiConfig {
  static const String baseUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://10.0.2.2:4000/api/v1',
  );

  static void assertValidForBuild() {
    if (!kReleaseMode) {
      return;
    }
    final uri = Uri.tryParse(baseUrl);
    if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) {
      throw StateError(
        'Release builds require an HTTPS API_URL passed via --dart-define or --dart-define-from-file (got: "$baseUrl").',
      );
    }
  }
}
