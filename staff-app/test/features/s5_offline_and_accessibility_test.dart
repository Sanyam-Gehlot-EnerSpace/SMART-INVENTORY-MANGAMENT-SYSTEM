import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/network/connectivity_provider.dart';
import 'package:staff_app/core/storage/app_database.dart';
import 'package:staff_app/core/storage/draft_repository.dart';
import 'package:staff_app/core/storage/stock_cache_repository.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_colors.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/core/theme/app_tokens.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/items/data/items_repository.dart';
import 'package:staff_app/features/items/domain/stock_level.dart';
import 'package:staff_app/features/items/presentation/inventory_controller.dart';
import 'package:staff_app/features/profile/presentation/profile_shell_screen.dart';
import 'package:staff_app/features/profile/presentation/settings_controller.dart';
import 'package:staff_app/features/stock_in/presentation/receive_screen.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

class _MockItemsRepository extends Mock implements ItemsRepository {}

class _TestAuthController extends AuthController {
  @override
  AuthState build() => const AuthState(
        status: AuthStatus.authenticated,
        user: User(
          id: 'u1',
          name: 'Sanyam Gehlot',
          email: 'staff@smartinventory.local',
          role: Role.staff,
          status: UserStatus.active,
          mustChangePassword: false,
          permissions: Permissions(
            viewCost: false,
            editItems: false,
            createTransfers: true,
            exportData: false,
            printLabels: true,
            approveSmallAdjustments: false,
            approvalLimitQty: 5,
          ),
          locationIds: ['loc-1'],
        ),
        locations: [_loc1],
        selectedLocation: _loc1,
      );
}

const _loc1 = Location(
  id: 'loc-1',
  name: 'Main Warehouse',
  code: 'WH-MAIN',
  type: LocationType.warehouse,
  active: true,
  allowNegative: false,
);

typedef _AdapterFn = Future<ResponseBody> Function(RequestOptions options);

class _FakeAdapter implements HttpClientAdapter {
  _FakeAdapter(this.handler);
  final _AdapterFn handler;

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

void main() {
  test('StockCacheRepository and RemoteItemsRepository serve cached stock offline',
      () async {
    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    final cache = StockCacheRepository(db);

    var failNetwork = false;
    final dio = Dio(BaseOptions(baseUrl: 'http://mock'));
    dio.httpClientAdapter = _FakeAdapter((options) async {
      if (failNetwork) {
        throw DioException(
          requestOptions: options,
          type: DioExceptionType.connectionError,
          message: 'offline',
        );
      }
      if (options.path == '/stock') {
        return ResponseBody.fromString(
          jsonEncode({
            'data': [
              {
                'itemId': 'item-1',
                'itemName': 'Cordless Drill 18V',
                'sku': 'SKU-001',
                'locationId': 'loc-1',
                'locationName': 'Main Warehouse',
                'binCode': 'A-01-01',
                'unitSymbol': 'pcs',
                'onHand': 25,
                'reserved': 2,
                'available': 23,
                'damaged': 0,
                'inTransit': 0,
                'health': 'HEALTHY',
              },
            ],
            'meta': {'page': 1, 'limit': 20, 'total': 1},
          }),
          200,
          headers: {
            Headers.contentTypeHeader: ['application/json'],
          },
        );
      }
      return ResponseBody.fromString(
        jsonEncode({
          'data': {
            'id': 'item-1',
            'sku': 'SKU-001',
            'name': 'Cordless Drill 18V',
            'barcode': '8901234567890',
            'categoryId': 'cat-1',
            'unitId': 'unit-1',
            'archived': false,
            'stock': [
              {
                'itemId': 'item-1',
                'itemName': 'Cordless Drill 18V',
                'sku': 'SKU-001',
                'locationId': 'loc-1',
                'onHand': 25,
                'reserved': 2,
                'available': 23,
                'damaged': 0,
                'inTransit': 0,
                'health': 'HEALTHY',
              },
            ],
          },
        }),
        200,
        headers: {
          Headers.contentTypeHeader: ['application/json'],
        },
      );
    });

    final repo = RemoteItemsRepository(dio, cache: cache);

    final onlineStock = await repo.listStock(locationId: 'loc-1');
    final onlineLookup = await repo.lookupByCode('8901234567890');
    expect(onlineStock.single.sku, 'SKU-001');
    expect(onlineLookup.item.name, 'Cordless Drill 18V');

    failNetwork = true;
    final offlineStock = await repo.listStock(locationId: 'loc-1');
    final offlineLookup = await repo.lookupByCode('8901234567890');
    expect(offlineStock.single.sku, 'SKU-001');
    expect(offlineStock.single.health, StockHealth.healthy);
    expect(offlineLookup.item.sku, 'SKU-001');
  });

  testWidgets('ReceiveScreen restores Drift draft, shows offline banner, blocks submit',
      (tester) async {
    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    final drafts = DraftRepository(db);
    await drafts.saveDraft('stock_in', {
      'lines': [
        {
          'itemId': 'item-1',
          'itemName': 'Cordless Drill 18V',
          'sku': 'SKU-001',
          'qty': 4,
        },
      ],
      'note': 'Saved offline draft',
    });

    final mockItems = _MockItemsRepository();
    when(() => mockItems.listBins('loc-1')).thenAnswer((_) async => const []);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          draftRepositoryProvider.overrideWithValue(drafts),
          isOfflineProvider.overrideWithValue(true),
        ],
        child: MaterialApp(
          theme: AppTheme.dark(),
          home: const ReceiveScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text('Offline — submissions are paused until reconnected.'),
      findsOneWidget,
    );
    expect(find.text('Cordless Drill 18V'), findsOneWidget);

    await tester.drag(find.byType(ListView), const Offset(0, -350));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Review Receipt'));
    await tester.pumpAndSettle();

    final confirmInkWell = tester.widget<InkWell>(
      find.ancestor(
        of: find.text('Confirm Receipt'),
        matching: find.byType(InkWell),
      ),
    );
    expect(confirmInkWell.onTap, isNull);
  });

  testWidgets('Dark theme, 200% text scaling, and haptics toggle work cleanly',
      (tester) async {
    final dark = AppTheme.dark();
    expect(dark.brightness, Brightness.dark);
    expect(dark.extension<AppTokens>()?.primaryPillBg, AppColorsDark.ink900);

    late ProviderContainer container;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
        ],
        child: Builder(
          builder: (context) {
            container = ProviderScope.containerOf(context);
            return MaterialApp(
              theme: dark,
              home: const MediaQuery(
                data: MediaQueryData(textScaler: TextScaler.linear(2.0)),
                child: ProfileShellScreen(),
              ),
            );
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.drag(find.byType(ListView), const Offset(0, -450));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Haptic Feedback'));
    await tester.pumpAndSettle();

    expect(
      container.read(settingsControllerProvider).hapticsEnabled,
      isFalse,
    );
    expect(AppTheme.hapticsEnabled, isFalse);
    container.read(settingsControllerProvider.notifier).setHapticsEnabled(true);
  });
}
