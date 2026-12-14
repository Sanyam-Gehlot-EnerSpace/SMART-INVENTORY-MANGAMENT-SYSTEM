import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/network/dio_client.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/features/auth/domain/user.dart';

class _InMemoryTokenStorage implements TokenStorage {
  String? accessToken;
  String? refreshToken;
  String? selectedLocationId;
  bool cleared = false;

  @override
  Future<void> clearAll() async {
    accessToken = null;
    refreshToken = null;
    selectedLocationId = null;
    cleared = true;
  }

  @override
  Future<String?> getAccessToken() async => accessToken;

  @override
  Future<String?> getRefreshToken() async => refreshToken;

  @override
  Future<String?> getSelectedLocationId() async => selectedLocationId;

  @override
  Future<void> saveSelectedLocationId(String locationId) async {
    selectedLocationId = locationId;
  }

  @override
  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
  }) async {
    this.accessToken = accessToken;
    if (refreshToken != null) {
      this.refreshToken = refreshToken;
    }
  }
}

typedef _AdapterHandler = Future<ResponseBody> Function(RequestOptions options);

class _FakeAdapter implements HttpClientAdapter {
  _FakeAdapter(this._handler);
  final _AdapterHandler _handler;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    return _handler(options);
  }
}

ResponseBody _jsonResponse(Map<String, dynamic> body, int status) {
  return ResponseBody.fromString(
    jsonEncode(body),
    status,
    headers: {
      Headers.contentTypeHeader: ['application/json'],
    },
  );
}

void main() {
  test('User and Location models parse contract JSON', () {
    final user = User.fromJson({
      'id': '11111111-1111-4111-8111-111111111111',
      'name': 'Sanyam Gehlot',
      'email': 'staff@smartinventory.local',
      'role': 'STAFF',
      'status': 'ACTIVE',
      'mustChangePassword': false,
      'permissions': {
        'viewCost': false,
        'editItems': false,
        'createTransfers': true,
        'exportData': false,
        'printLabels': true,
        'approveSmallAdjustments': false,
        'approvalLimitQty': 5,
      },
      'locationIds': ['22222222-2222-4222-8222-222222222221'],
    });

    final location = Location.fromJson({
      'id': '22222222-2222-4222-8222-222222222221',
      'name': 'Main Warehouse',
      'code': 'WH-MAIN',
      'type': 'WAREHOUSE',
      'active': true,
      'allowNegative': false,
    });

    expect(user.role, Role.staff);
    expect(user.permissions.approvalLimitQty, 5);
    expect(location.type, LocationType.warehouse);
  });

  test('DioClient sends X-Client: mobile and refreshes once on parallel 401s', () async {
    final storage = _InMemoryTokenStorage()
      ..accessToken = 'expired-token'
      ..refreshToken = 'rt-1';

    var refreshCalls = 0;
    final observedClients = <String?>[];

    final refreshDio = Dio(BaseOptions(baseUrl: 'http://mock'));
    refreshDio.httpClientAdapter = _FakeAdapter((options) async {
      refreshCalls++;
      observedClients.add(options.headers['X-Client'] as String?);
      return _jsonResponse({
        'data': {
          'accessToken': 'fresh-token',
          'refreshToken': 'rt-2',
        },
      }, 200);
    });

    final client = DioClient(
      tokenStorage: storage,
      baseUrl: 'http://mock',
      refreshDio: refreshDio,
    );

    client.dio.httpClientAdapter = _FakeAdapter((options) async {
      observedClients.add(options.headers['X-Client'] as String?);
      if (options.headers['Authorization'] == 'Bearer fresh-token') {
        return _jsonResponse({'data': {'ok': true}}, 200);
      }
      return _jsonResponse({
        'error': {
          'code': 'UNAUTHENTICATED',
          'message': 'Expired',
          'details': [],
        },
      }, 401);
    });

    final results = await Future.wait([
      client.dio.get<Map<String, dynamic>>('/items'),
      client.dio.get<Map<String, dynamic>>('/locations'),
    ]);

    expect(results[0].statusCode, 200);
    expect(results[1].statusCode, 200);
    expect(refreshCalls, 1);
    expect(storage.accessToken, 'fresh-token');
    expect(storage.refreshToken, 'rt-2');
    expect(observedClients.every((v) => v == 'mobile'), isTrue);
  });

  test('DioClient invokes onPasswordChangeRequired on 403 PASSWORD_CHANGE_REQUIRED', () async {
    final storage = _InMemoryTokenStorage()..accessToken = 'token';
    var passwordChangeTriggered = false;

    final client = DioClient(
      tokenStorage: storage,
      baseUrl: 'http://mock',
      onPasswordChangeRequired: () => passwordChangeTriggered = true,
    );

    client.dio.httpClientAdapter = _FakeAdapter((_) async {
      return _jsonResponse({
        'error': {
          'code': 'PASSWORD_CHANGE_REQUIRED',
          'message': 'Must change password',
          'details': [],
        },
      }, 403);
    });

    await expectLater(
      client.dio.get<dynamic>('/locations'),
      throwsA(isA<DioException>()),
    );
    expect(passwordChangeTriggered, isTrue);
  });

  test('DioClient clears tokens and calls onSessionExpired when refresh fails', () async {
    final storage = _InMemoryTokenStorage()
      ..accessToken = 'expired-token'
      ..refreshToken = 'bad-rt';
    var sessionExpired = false;

    final refreshDio = Dio(BaseOptions(baseUrl: 'http://mock'));
    refreshDio.httpClientAdapter = _FakeAdapter((_) async {
      return _jsonResponse({
        'error': {
          'code': 'UNAUTHENTICATED',
          'message': 'Invalid refresh token',
          'details': [],
        },
      }, 401);
    });

    final client = DioClient(
      tokenStorage: storage,
      baseUrl: 'http://mock',
      refreshDio: refreshDio,
      onSessionExpired: () => sessionExpired = true,
    );

    client.dio.httpClientAdapter = _FakeAdapter((_) async {
      return _jsonResponse({
        'error': {
          'code': 'UNAUTHENTICATED',
          'message': 'Expired',
          'details': [],
        },
      }, 401);
    });

    await expectLater(
      client.dio.get<dynamic>('/auth/me'),
      throwsA(isA<DioException>()),
    );
    expect(sessionExpired, isTrue);
    expect(storage.cleared, isTrue);
  });
}
