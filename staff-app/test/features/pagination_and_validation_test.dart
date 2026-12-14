import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/network/api_exception.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/auth/presentation/change_password_screen.dart';
import 'package:staff_app/features/items/data/items_repository.dart';
import 'package:staff_app/features/items/presentation/inventory_controller.dart';

class _StubAdapter implements HttpClientAdapter {
  _StubAdapter(this.handler);
  final Future<ResponseBody> Function(RequestOptions options) handler;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) =>
      handler(options);
}

class _FakeStorage implements TokenStorage {
  @override
  Future<void> clearAll() async {}
  @override
  Future<String?> getAccessToken() async => 'tok';
  @override
  Future<String?> getRefreshToken() async => 'ref';
  @override
  Future<String?> getSelectedLocationId() async => 'loc-1';
  @override
  Future<void> saveSelectedLocationId(String locationId) async {}
  @override
  Future<void> saveTokens({required String accessToken, String? refreshToken}) async {}
}

class _MockAuthRepo extends Mock implements AuthRepository {}

void main() {
  test('InventoryStockNotifier loads page 1 and appends page 2 on loadMore', () async {
    final requestedPages = <int>[];
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost/api/v1'));
    dio.httpClientAdapter = _StubAdapter((options) async {
      final page = (options.queryParameters['page'] as int?) ?? 1;
      requestedPages.add(page);
      final items = page == 1
          ? [
              {
                'itemId': 'i-1',
                'itemName': 'Item 1',
                'sku': 'SKU-1',
                'locationId': 'loc-1',
                'onHand': 10,
                'reserved': 0,
                'available': 10,
                'damaged': 0,
                'inTransit': 0,
                'health': 'HEALTHY',
              },
            ]
          : [
              {
                'itemId': 'i-2',
                'itemName': 'Item 2',
                'sku': 'SKU-2',
                'locationId': 'loc-1',
                'onHand': 5,
                'reserved': 0,
                'available': 5,
                'damaged': 0,
                'inTransit': 0,
                'health': 'LOW',
              },
            ];
      return ResponseBody.fromString(
        jsonEncode({
          'data': items,
          'meta': {'page': page, 'limit': 20, 'total': 2},
        }),
        200,
        headers: {
          Headers.contentTypeHeader: ['application/json'],
        },
      );
    });

    final container = ProviderContainer(
      overrides: [
        itemsRepositoryProvider.overrideWithValue(RemoteItemsRepository(dio)),
      ],
    );
    addTearDown(container.dispose);

    final firstPage = await container.read(inventoryStockProvider.future);
    expect(firstPage.map((e) => e.sku).toList(), ['SKU-1']);
    expect(container.read(inventoryStockProvider.notifier).hasMore, isTrue);

    await container.read(inventoryStockProvider.notifier).loadMore();
    final afterLoadMore = container.read(inventoryStockProvider).value!;
    expect(afterLoadMore.map((e) => e.sku).toList(), ['SKU-1', 'SKU-2']);
    expect(container.read(inventoryStockProvider.notifier).hasMore, isFalse);
    expect(requestedPages, [1, 2]);
  });

  testWidgets('ChangePasswordScreen surfaces backend field errors inline', (tester) async {
    final mockAuth = _MockAuthRepo();
    when(
      () => mockAuth.changePassword(
        currentPassword: 'WrongPassword1',
        newPassword: 'Password123',
      ),
    ).thenThrow(
      const ApiException(
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        statusCode: 400,
        details: [
          {'field': 'currentPassword', 'message': 'Current password is incorrect'},
          {'field': 'newPassword', 'message': 'Must include special character'},
        ],
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tokenStorageProvider.overrideWithValue(_FakeStorage()),
          authRepositoryProvider.overrideWithValue(mockAuth),
          authControllerProvider.overrideWith(
            () => _PreloadedAuthController(const AuthState(status: AuthStatus.mustChangePassword)),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const ChangePasswordScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'WrongPassword1');
    await tester.enterText(fields.at(1), 'Password123');
    await tester.enterText(fields.at(2), 'Password123');
    await tester.tap(find.text('Update Password'));
    await tester.pumpAndSettle();

    expect(find.text('Current password is incorrect'), findsOneWidget);
    expect(find.text('Must include special character'), findsOneWidget);
  });
}

class _PreloadedAuthController extends AuthController {
  _PreloadedAuthController(this._initial);
  final AuthState _initial;

  @override
  AuthState build() => _initial;
}
