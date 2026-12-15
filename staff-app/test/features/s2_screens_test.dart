import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/models/master_data.dart';
import 'package:staff_app/core/network/api_exception.dart';
import 'package:staff_app/core/storage/app_database.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/features/alerts/domain/app_notification.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/home/data/home_repository.dart';
import 'package:staff_app/features/home/domain/home_data.dart';
import 'package:staff_app/features/home/presentation/home_controller.dart';
import 'package:staff_app/features/home/presentation/home_screen.dart';
import 'package:staff_app/features/items/data/items_repository.dart';
import 'package:staff_app/features/items/domain/item.dart';
import 'package:staff_app/features/items/domain/movement.dart';
import 'package:staff_app/features/items/domain/stock_level.dart';
import 'package:staff_app/features/items/presentation/inventory_controller.dart';
import 'package:staff_app/features/items/presentation/inventory_screen.dart';
import 'package:staff_app/features/items/presentation/item_sheet.dart';
import 'package:staff_app/features/requests/domain/inventory_request.dart';
import 'package:staff_app/features/scan/data/camera_permission_service.dart';
import 'package:staff_app/features/scan/presentation/scan_screen.dart';
import 'package:staff_app/features/tasks/domain/task_item.dart';
import 'package:staff_app/features/tasks/presentation/tasks_screen.dart';
import 'package:staff_app/shared/widgets/app_backdrop.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

class _MockHomeRepository extends Mock implements HomeRepository {}

class _MockItemsRepository extends Mock implements ItemsRepository {}

class _MockPermissionService extends Mock implements CameraPermissionService {}

const _testUser = User(
  id: '11111111-1111-4111-8111-111111111111',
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
  locationIds: ['22222222-2222-4222-8222-222222222221'],
);

const _testLocation = Location(
  id: '22222222-2222-4222-8222-222222222221',
  name: 'Main Warehouse',
  code: 'WH-MAIN',
  type: LocationType.warehouse,
  active: true,
  allowNegative: false,
);

final _testLookup = ItemLookupResult(
  item: const Item(
    id: '77777777-7777-4777-8777-777777777771',
    sku: 'SKU-001',
    name: 'Cordless Drill 18V',
    barcode: '8901234567890',
    categoryId: '44444444-4444-4444-8444-444444444441',
    unitId: '66666666-6666-4666-8666-666666666661',
    costPrice: '800.00',
    sellingPrice: '1250.50',
    archived: false,
  ),
  stock: const [
    StockLevel(
      itemId: '77777777-7777-4777-8777-777777777771',
      itemName: 'Cordless Drill 18V',
      sku: 'SKU-001',
      locationId: '22222222-2222-4222-8222-222222222221',
      binCode: 'A-01-01',
      onHand: 25,
      reserved: 2,
      available: 23,
      damaged: 0,
      inTransit: 5,
      reorderLevel: 10,
      health: StockHealth.healthy,
    ),
  ],
);

void main() {
  testWidgets('HomeScreen displays API data without fake progress metrics',
      (tester) async {
    final mockHome = _MockHomeRepository();
    final mockAuth = _MockAuthRepository();
    final mockStorage = _MockTokenStorage();
    when(() => mockStorage.getAccessToken()).thenAnswer((_) async => 'tok');
    when(() => mockStorage.getSelectedLocationId())
        .thenAnswer((_) async => _testLocation.id);
    when(() => mockAuth.getMe()).thenAnswer((_) async => _testUser);
    when(() => mockAuth.getLocations()).thenAnswer((_) async => [_testLocation]);
    when(() => mockHome.loadHome()).thenAnswer(
      (_) async => HomeData(
        tasks: [
          TaskItem(
            id: 't1',
            type: TaskType.receiveTransfer,
            refId: 'r1',
            title: 'Receive TRF-2026-0001',
            locationId: _testLocation.id,
            itemCount: 3,
            priority: TaskPriority.high,
            createdAt: DateTime(2026, 12, 14),
          ),
        ],
        alerts: [
          AppNotification(
            id: 'a1',
            type: 'LOW_STOCK',
            title: 'Low stock alert',
            body: 'Safety Helmet below reorder level',
            read: false,
            createdAt: DateTime(2026, 12, 14),
          ),
        ],
        requests: [
          InventoryRequest(
            id: 'req1',
            type: 'DAMAGE',
            status: 'PENDING',
            locationId: _testLocation.id,
            photoUrls: const [],
            createdAt: DateTime(2026, 12, 14),
          ),
        ],
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(mockAuth),
          tokenStorageProvider.overrideWithValue(mockStorage),
          homeRepositoryProvider.overrideWithValue(mockHome),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const AppBackdrop(child: HomeScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text("Today's Progress"), findsNothing);
    expect(find.text('Receive TRF-2026-0001'), findsOneWidget);
    expect(find.text('Low stock alert'), findsOneWidget);
    expect(find.text('DAMAGE'), findsOneWidget);
    expect(find.text('Report Issue'), findsOneWidget);
  });

  testWidgets('InventoryScreen lists stock and opens ItemSheet on tap',
      (tester) async {
    final mockItems = _MockItemsRepository();
    when(() => mockItems.listCategories()).thenAnswer(
      (_) async => const [Category(id: 'cat-1', name: 'Power Tools')],
    );
    when(
      () => mockItems.listStock(
        locationId: any(named: 'locationId'),
        categoryId: any(named: 'categoryId'),
        query: any(named: 'query'),
        health: any(named: 'health'),
      ),
    ).thenAnswer((_) async => [
          const StockLevel(
            itemId: '77777777-7777-4777-8777-777777777771',
            itemName: 'Cordless Drill 18V',
            sku: 'SKU-001',
            locationId: '22222222-2222-4222-8222-222222222221',
            locationName: 'Main Warehouse',
            binCode: 'A-01-01',
            unitSymbol: 'pcs',
            onHand: 25,
            reserved: 2,
            available: 23,
            damaged: 0,
            inTransit: 5,
            reorderLevel: 10,
            health: StockHealth.healthy,
          ),
        ]);
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _testLookup);
    when(() => mockItems.listItemMovements(_testLookup.item.id)).thenAnswer(
      (_) async => [
        Movement(
          id: 'm1',
          type: 'STOCK_IN',
          itemId: _testLookup.item.id,
          itemName: _testLookup.item.name,
          locationId: _testLocation.id,
          qty: 10,
          userId: _testUser.id,
          userName: _testUser.name,
          createdAt: DateTime(2026, 12, 14),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          itemsRepositoryProvider.overrideWithValue(mockItems),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const AppBackdrop(child: InventoryScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Cordless Drill 18V'), findsOneWidget);
    expect(find.text('SKU-001'), findsOneWidget);
    expect(find.text('23 pcs'), findsOneWidget);
    expect(find.text('Power Tools'), findsOneWidget);

    await tester.tap(find.text('Cordless Drill 18V'));
    await tester.pumpAndSettle();

    expect(find.text('25'), findsOneWidget);
    expect(find.text('Available: 23'), findsOneWidget);
    expect(find.text('Cost Price'), findsNothing);

    await tester.tap(find.text('Movements'));
    await tester.pumpAndSettle();
    expect(find.text('STOCK_IN'), findsOneWidget);

    await tester.tap(find.text('Info'));
    await tester.pumpAndSettle();
    expect(find.text('Selling Price'), findsOneWidget);
    expect(find.text('Cost Price'), findsNothing);
    expect(find.text('Stock In'), findsOneWidget);
    expect(find.text('Stock Out'), findsOneWidget);
    expect(find.text('Move'), findsOneWidget);
    expect(find.text('Adjust'), findsOneWidget);
    expect(find.text('Report'), findsOneWidget);
  });

  testWidgets('ScanScreen handles permission prompt, manual lookup, and 404',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockPerms = _MockPermissionService();
    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    when(() => mockPerms.checkStatus())
        .thenAnswer((_) async => CameraPermissionState.prompt);
    when(() => mockPerms.requestPermission())
        .thenAnswer((_) async => CameraPermissionState.denied);
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _testLookup);
    when(() => mockItems.lookupByCode('MISSING-999')).thenAnswer(
      (_) async => throw const ApiException(
        code: 'NOT_FOUND',
        message: 'Not found',
        statusCode: 404,
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appDatabaseProvider.overrideWithValue(db),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          cameraPermissionServiceProvider.overrideWithValue(mockPerms),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const AppBackdrop(child: ScanScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Allow Camera'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'MISSING-999');
    await tester.tap(find.text('Lookup'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));

    expect(
      find.text('Item "MISSING-999" was not found.'),
      findsOneWidget,
    );
    expect(find.text('New Item Request'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'SKU-001');
    await tester.tap(find.text('Lookup'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(ItemSheet), findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(ItemSheet),
        matching: find.text('Cordless Drill 18V'),
      ),
      findsOneWidget,
    );
    expect(find.text('Recently scanned'), findsOneWidget);
  });

  testWidgets('ScanScreen permanentlyDenied shows Open Settings CTA',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockPerms = _MockPermissionService();
    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    when(() => mockPerms.checkStatus())
        .thenAnswer((_) async => CameraPermissionState.permanentlyDenied);
    when(() => mockPerms.openSettings()).thenAnswer((_) async => true);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appDatabaseProvider.overrideWithValue(db),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          cameraPermissionServiceProvider.overrideWithValue(mockPerms),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const AppBackdrop(child: ScanScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Camera permission is disabled'), findsOneWidget);
    expect(find.text('Open Settings'), findsOneWidget);
    await tester.tap(find.text('Open Settings'));
    await tester.pumpAndSettle();
    verify(() => mockPerms.openSettings()).called(1);
  });

  testWidgets('TasksScreen renders tasks and filters by Transfers and Requests',
      (tester) async {
    final mockHome = _MockHomeRepository();
    final mockAuth = _MockAuthRepository();
    final mockStorage = _MockTokenStorage();
    when(() => mockStorage.getAccessToken()).thenAnswer((_) async => 'tok');
    when(() => mockStorage.getSelectedLocationId())
        .thenAnswer((_) async => _testLocation.id);
    when(() => mockAuth.getMe()).thenAnswer((_) async => _testUser);
    when(() => mockAuth.getLocations()).thenAnswer((_) async => [_testLocation]);
    when(() => mockHome.loadHome()).thenAnswer(
      (_) async => HomeData(
        tasks: [
          TaskItem(
            id: 't1',
            type: TaskType.receiveTransfer,
            refId: 'r1',
            title: 'Receive TRF-2026-0001',
            locationId: _testLocation.id,
            itemCount: 3,
            priority: TaskPriority.high,
            createdAt: DateTime(2026, 12, 14),
          ),
          TaskItem(
            id: 't2',
            type: TaskType.fixRequest,
            refId: 'req-sb',
            title: 'Resubmit DAMAGE request',
            locationId: _testLocation.id,
            itemCount: 1,
            priority: TaskPriority.normal,
            createdAt: DateTime(2026, 12, 14),
          ),
        ],
        alerts: const [],
        requests: const [],
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(mockAuth),
          tokenStorageProvider.overrideWithValue(mockStorage),
          homeRepositoryProvider.overrideWithValue(mockHome),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const AppBackdrop(child: TasksScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Receive TRF-2026-0001'), findsOneWidget);
    expect(find.text('Resubmit DAMAGE request'), findsOneWidget);

    await tester.tap(find.text('Transfers'));
    await tester.pumpAndSettle();
    expect(find.text('Receive TRF-2026-0001'), findsOneWidget);
    expect(find.text('Resubmit DAMAGE request'), findsNothing);

    await tester.tap(find.text('Requests'));
    await tester.pumpAndSettle();
    expect(find.text('Receive TRF-2026-0001'), findsNothing);
    expect(find.text('Resubmit DAMAGE request'), findsOneWidget);
  });

  testWidgets(
      'ScanScreen supports continuous scan mode and persists recent scans',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockPerms = _MockPermissionService();
    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);

    when(() => mockPerms.checkStatus())
        .thenAnswer((_) async => CameraPermissionState.prompt);
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _testLookup);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appDatabaseProvider.overrideWithValue(db),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          cameraPermissionServiceProvider.overrideWithValue(mockPerms),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const AppBackdrop(child: ScanScreen()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('scan-mode-continuous')));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), 'SKU-001');
    await tester.tap(find.text('Lookup'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));

    expect(find.text('1 scanned'), findsOneWidget);
    expect(find.text('Scanned Cordless Drill 18V'), findsOneWidget);
    expect(find.text('Recently scanned'), findsOneWidget);
    expect(find.text('SKU-001'), findsOneWidget);

    await tester.ensureVisible(find.text('Clear'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Clear'));
    await tester.pumpAndSettle();
    expect(find.text('Recently scanned'), findsNothing);
  });
}
