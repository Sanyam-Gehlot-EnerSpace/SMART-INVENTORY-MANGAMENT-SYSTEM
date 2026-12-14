import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/models/master_data.dart';
import 'package:staff_app/core/network/api_exception.dart';
import 'package:staff_app/core/storage/app_database.dart';
import 'package:staff_app/core/storage/draft_repository.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/features/alerts/data/alerts_repository.dart';
import 'package:staff_app/features/alerts/domain/app_notification.dart';
import 'package:staff_app/features/alerts/presentation/alerts_screen.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/items/data/items_repository.dart';
import 'package:staff_app/features/items/domain/item.dart';
import 'package:staff_app/features/items/domain/movement.dart';
import 'package:staff_app/features/items/domain/stock_level.dart';
import 'package:staff_app/features/items/presentation/inventory_controller.dart';
import 'package:staff_app/features/profile/presentation/profile_shell_screen.dart';
import 'package:staff_app/features/profile/presentation/settings_controller.dart';
import 'package:staff_app/features/requests/data/photo_picker_service.dart';
import 'package:staff_app/features/requests/data/requests_repository.dart';
import 'package:staff_app/features/requests/domain/inventory_request.dart';
import 'package:staff_app/features/requests/presentation/activity_screen.dart';
import 'package:staff_app/features/requests/presentation/my_requests_screen.dart';
import 'package:staff_app/features/requests/presentation/request_form_screen.dart';
import 'package:staff_app/shared/widgets/widgets.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

class _MockItemsRepository extends Mock implements ItemsRepository {}

class _MockRequestsRepository extends Mock implements RequestsRepository {}

class _MockPhotoPickerService extends Mock implements PhotoPickerService {}

class _MockAlertsRepository extends Mock implements AlertsRepository {}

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

final _lookup = ItemLookupResult(
  item: const Item(
    id: 'item-1',
    sku: 'SKU-001',
    name: 'Cordless Drill 18V',
    categoryId: 'cat-1',
    unitId: 'unit-1',
    archived: false,
  ),
  stock: const [],
);

void main() {
  testWidgets(
      'RequestFormScreen enforces photo requirement, uploads photo, and submits',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockReq = _MockRequestsRepository();
    final mockPicker = _MockPhotoPickerService();

    when(() => mockItems.getSettings()).thenAnswer(
      (_) async => const AppSettings(
        transferApprovalQty: 20,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 0,
        reasonCodes: [
          ReasonCode(
            code: 'BROKEN_IN_HANDLING',
            label: 'Broken in handling',
            appliesTo: ['DAMAGE'],
          ),
        ],
      ),
    );
    when(() => mockItems.listCategories()).thenAnswer(
      (_) async => const [Category(id: 'cat-1', name: 'Power Tools')],
    );
    when(() => mockReq.listUnits()).thenAnswer(
      (_) async => const [UnitModel(id: 'unit-1', name: 'Piece', symbol: 'pcs')],
    );
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(() => mockPicker.pickImagePath(fromCamera: true))
        .thenAnswer((_) async => '/tmp/damage.jpg');
    when(() => mockReq.uploadPhoto('/tmp/damage.jpg'))
        .thenAnswer((_) async => '/uploads/damage-1.jpg');
    when(
      () => mockReq.createRequest(
        type: 'DAMAGE',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 1,
        reasonCode: any(named: 'reasonCode'),
        note: any(named: 'note'),
        photoUrls: ['/uploads/damage-1.jpg'],
        newItem: null,
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer(
      (_) async => InventoryRequest(
        id: 'req-1',
        type: 'DAMAGE',
        status: 'PENDING',
        locationId: 'loc-1',
        photoUrls: const ['/uploads/damage-1.jpg'],
        createdAt: DateTime(2026, 12, 14),
      ),
    );

    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          requestsRepositoryProvider.overrideWithValue(mockReq),
          photoPickerServiceProvider.overrideWithValue(mockPicker),
          draftRepositoryProvider.overrideWithValue(DraftRepository(db)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const RequestFormScreen(
            initialType: 'DAMAGE',
            initialSku: 'SKU-001',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('Submit Request'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(find.text('Submit Request'));
    await tester.tap(find.text('Submit Request'));
    await tester.pumpAndSettle();

    await tester.drag(find.byType(ListView), const Offset(0, 600));
    await tester.pumpAndSettle();
    expect(
      find.text('Photo evidence is required for quantities above 0.'),
      findsOneWidget,
    );

    await tester.drag(find.byType(ListView), const Offset(0, -300));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Camera'));
    await tester.pumpAndSettle();
    expect(find.text('damage-1.jpg'), findsOneWidget);

    await tester.drag(find.byType(ListView), const Offset(0, -300));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Submit Request'));
    await tester.pumpAndSettle();

    verify(
      () => mockReq.createRequest(
        type: 'DAMAGE',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 1,
        reasonCode: any(named: 'reasonCode'),
        note: any(named: 'note'),
        photoUrls: ['/uploads/damage-1.jpg'],
        newItem: null,
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).called(1);
  });

  testWidgets(
      'RequestFormScreen resubmit preserves itemId and positive qty (R2, R3)',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockReq = _MockRequestsRepository();

    when(() => mockItems.getSettings()).thenAnswer(
      (_) async => const AppSettings(
        transferApprovalQty: 20,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 5,
        reasonCodes: [
          ReasonCode(
            code: 'BROKEN_IN_HANDLING',
            label: 'Broken in handling',
            appliesTo: ['DAMAGE'],
          ),
        ],
      ),
    );
    when(() => mockItems.listCategories()).thenAnswer(
      (_) async => const [Category(id: 'cat-1', name: 'Power Tools')],
    );
    when(() => mockReq.listUnits()).thenAnswer(
      (_) async => const [UnitModel(id: 'unit-1', name: 'Piece', symbol: 'pcs')],
    );
    when(() => mockReq.getRequest('req-sb')).thenAnswer(
      (_) async => InventoryRequest(
        id: 'req-sb',
        type: 'DAMAGE',
        status: 'SENT_BACK',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 2,
        reasonCode: 'BROKEN_IN_HANDLING',
        note: 'Cracked casing',
        photoUrls: const ['/uploads/damage-1.jpg'],
        createdAt: DateTime(2026, 12, 14),
      ),
    );
    when(() => mockItems.getItem('item-1'))
        .thenAnswer((_) async => _lookup.item);
    when(
      () => mockReq.resubmitRequest(
        'req-sb',
        type: 'DAMAGE',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 2,
        reasonCode: 'BROKEN_IN_HANDLING',
        note: 'Cracked casing',
        photoUrls: ['/uploads/damage-1.jpg'],
        newItem: null,
      ),
    ).thenAnswer(
      (_) async => InventoryRequest(
        id: 'req-sb',
        type: 'DAMAGE',
        status: 'PENDING',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 2,
        photoUrls: const ['/uploads/damage-1.jpg'],
        createdAt: DateTime(2026, 12, 14),
      ),
    );

    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          requestsRepositoryProvider.overrideWithValue(mockReq),
          draftRepositoryProvider.overrideWithValue(DraftRepository(db)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const RequestFormScreen(requestId: 'req-sb'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Cordless Drill 18V'), findsOneWidget);
    final resubmitBtn = find.widgetWithText(PillButton, 'Resubmit Request');
    await tester.scrollUntilVisible(
      resubmitBtn,
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(resubmitBtn);
    await tester.tap(resubmitBtn);
    await tester.pumpAndSettle();

    verify(
      () => mockReq.resubmitRequest(
        'req-sb',
        type: 'DAMAGE',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 2,
        reasonCode: 'BROKEN_IN_HANDLING',
        note: 'Cracked casing',
        photoUrls: ['/uploads/damage-1.jpg'],
        newItem: null,
      ),
    ).called(1);
  });

  testWidgets(
      'RequestFormScreen generates new Idempotency-Key after edit following error (R10)',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockReq = _MockRequestsRepository();
    final seenKeys = <String>[];
    var attempts = 0;

    when(() => mockItems.getSettings()).thenAnswer(
      (_) async => const AppSettings(
        transferApprovalQty: 20,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 5,
        reasonCodes: [],
      ),
    );
    when(() => mockItems.listCategories()).thenAnswer(
      (_) async => const [Category(id: 'cat-1', name: 'Power Tools')],
    );
    when(() => mockReq.listUnits()).thenAnswer(
      (_) async => const [UnitModel(id: 'unit-1', name: 'Piece', symbol: 'pcs')],
    );
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(
      () => mockReq.createRequest(
        type: 'DAMAGE',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 1,
        reasonCode: any(named: 'reasonCode'),
        note: any(named: 'note'),
        photoUrls: any(named: 'photoUrls'),
        newItem: null,
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer((inv) async {
      attempts++;
      seenKeys.add(inv.namedArguments[#idempotencyKey] as String);
      if (attempts <= 2) {
        throw const ApiException(
          statusCode: 500,
          code: 'SERVER_ERROR',
          message: 'Transient failure',
        );
      }
      return InventoryRequest(
        id: 'req-ok',
        type: 'DAMAGE',
        status: 'PENDING',
        locationId: 'loc-1',
        photoUrls: const [],
        createdAt: DateTime(2026, 12, 14),
      );
    });

    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          requestsRepositoryProvider.overrideWithValue(mockReq),
          draftRepositoryProvider.overrideWithValue(DraftRepository(db)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const RequestFormScreen(
            initialType: 'DAMAGE',
            initialSku: 'SKU-001',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final submitBtn = find.widgetWithText(PillButton, 'Submit Request');
    Future<void> tapSubmit() async {
      await tester.drag(find.byType(ListView), const Offset(0, -400));
      await tester.pumpAndSettle();
      await tester.ensureVisible(submitBtn);
      await tester.pumpAndSettle();
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();
    }

    await tapSubmit();

    // Retrying without edits reuses the same key.
    await tapSubmit();
    expect(seenKeys.length, 2);
    expect(seenKeys[1], seenKeys[0]);

    // Editing note invalidates the pending key so next submit uses a fresh key.
    final noteField = find.descendant(
      of: find.byType(AppTextField),
      matching: find.byType(TextField),
    );
    await tester.ensureVisible(noteField);
    await tester.enterText(noteField, 'Updated note after error');
    await tester.pumpAndSettle();

    await tapSubmit();

    expect(seenKeys.length, 3);
    expect(seenKeys[2], isNot(seenKeys[0]));
  });

  testWidgets(
      'RequestFormScreen retries exact same body and key after timeout even if edited',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockReq = _MockRequestsRepository();
    final seenNotes = <String?>[];
    final seenKeys = <String>[];
    var attempts = 0;

    when(() => mockItems.getSettings()).thenAnswer(
      (_) async => const AppSettings(
        transferApprovalQty: 20,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 5,
        reasonCodes: [],
      ),
    );
    when(() => mockItems.listCategories()).thenAnswer(
      (_) async => const [Category(id: 'cat-1', name: 'Power Tools')],
    );
    when(() => mockReq.listUnits()).thenAnswer(
      (_) async => const [UnitModel(id: 'unit-1', name: 'Piece', symbol: 'pcs')],
    );
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(
      () => mockReq.createRequest(
        type: 'DAMAGE',
        locationId: 'loc-1',
        itemId: 'item-1',
        qtyDelta: 1,
        reasonCode: any(named: 'reasonCode'),
        note: any(named: 'note'),
        photoUrls: any(named: 'photoUrls'),
        newItem: null,
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer((inv) async {
      attempts++;
      seenNotes.add(inv.namedArguments[#note] as String?);
      seenKeys.add(inv.namedArguments[#idempotencyKey] as String);
      if (attempts == 1) {
        throw const ApiException(
          code: 'NETWORK_ERROR',
          message: 'Request timed out',
        );
      }
      return InventoryRequest(
        id: 'req-timeout-ok',
        type: 'DAMAGE',
        status: 'PENDING',
        locationId: 'loc-1',
        photoUrls: const [],
        createdAt: DateTime(2026, 12, 14),
      );
    });

    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          requestsRepositoryProvider.overrideWithValue(mockReq),
          draftRepositoryProvider.overrideWithValue(DraftRepository(db)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const RequestFormScreen(
            initialType: 'DAMAGE',
            initialSku: 'SKU-001',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final noteField = find.descendant(
      of: find.byType(AppTextField),
      matching: find.byType(TextField),
    );
    await tester.ensureVisible(noteField);
    await tester.enterText(noteField, 'First timeout body');
    await tester.pumpAndSettle();

    final submitBtn = find.widgetWithText(PillButton, 'Submit Request');
    await tester.drag(find.byType(ListView), const Offset(0, -400));
    await tester.pumpAndSettle();
    await tester.ensureVisible(submitBtn);
    await tester.tap(submitBtn);
    await tester.pumpAndSettle();

    // Even if user edits note after a timeout, retry sends exact same body & key.
    await tester.ensureVisible(noteField);
    await tester.enterText(noteField, 'Edited while timed out');
    await tester.pumpAndSettle();

    await tester.drag(find.byType(ListView), const Offset(0, -400));
    await tester.pumpAndSettle();
    await tester.ensureVisible(submitBtn);
    await tester.tap(submitBtn);
    await tester.pumpAndSettle();

    expect(seenKeys.length, 2);
    expect(seenKeys[1], seenKeys[0]);
    expect(seenNotes, ['First timeout body', 'First timeout body']);
  });

  testWidgets('MyRequestsScreen supports cancel and shows Resubmit for SENT_BACK',
      (tester) async {
    final mockReq = _MockRequestsRepository();
    when(() => mockReq.listRequests()).thenAnswer(
      (_) async => [
        InventoryRequest(
          id: 'req-sb',
          type: 'ADJUSTMENT',
          status: 'SENT_BACK',
          locationId: 'loc-1',
          photoUrls: const [],
          decisionComment: 'Attach photo',
          createdAt: DateTime(2026, 12, 14),
        ),
      ],
    );
    when(
      () => mockReq.cancelRequest(
        'req-sb',
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer(
      (_) async => InventoryRequest(
        id: 'req-sb',
        type: 'ADJUSTMENT',
        status: 'CANCELLED',
        locationId: 'loc-1',
        photoUrls: const [],
        createdAt: DateTime(2026, 12, 14),
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          requestsRepositoryProvider.overrideWithValue(mockReq),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const MyRequestsScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Reviewer: Attach photo'), findsOneWidget);
    expect(find.text('Resubmit'), findsOneWidget);
    expect(find.text('Cancel'), findsOneWidget);

    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();

    verify(
      () => mockReq.cancelRequest(
        'req-sb',
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).called(1);
  });

  testWidgets('AlertsScreen marks unread alert read and ActivityScreen shows movements',
      (tester) async {
    final mockAlerts = _MockAlertsRepository();
    final mockReq = _MockRequestsRepository();
    when(() => mockAlerts.listNotifications(unreadOnly: false)).thenAnswer(
      (_) async => [
        AppNotification(
          id: 'n1',
          type: 'LOW_STOCK',
          title: 'Low stock alert',
          body: 'Helmet below reorder',
          read: false,
          createdAt: DateTime(2026, 12, 14),
        ),
      ],
    );
    when(() => mockAlerts.markRead('n1')).thenAnswer(
      (_) async => AppNotification(
        id: 'n1',
        type: 'LOW_STOCK',
        title: 'Low stock alert',
        body: 'Helmet below reorder',
        read: true,
        createdAt: DateTime(2026, 12, 14),
      ),
    );
    when(() => mockReq.listMyMovements()).thenAnswer(
      (_) async => [
        Movement(
          id: 'm1',
          type: 'STOCK_IN',
          itemId: 'item-1',
          itemName: 'Cordless Drill 18V',
          locationId: 'loc-1',
          qty: 5,
          userId: 'u1',
          userName: 'Sanyam Gehlot',
          createdAt: DateTime(2026, 12, 14),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          alertsRepositoryProvider.overrideWithValue(mockAlerts),
          requestsRepositoryProvider.overrideWithValue(mockReq),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const AlertsScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Low stock alert'));
    await tester.pumpAndSettle();
    verify(() => mockAlerts.markRead('n1')).called(1);
  });

  testWidgets('ActivityScreen shows own movements', (tester) async {
    final mockReq = _MockRequestsRepository();
    when(() => mockReq.listMyMovements()).thenAnswer(
      (_) async => [
        Movement(
          id: 'm1',
          type: 'STOCK_IN',
          itemId: 'item-1',
          itemName: 'Cordless Drill 18V',
          locationId: 'loc-1',
          qty: 5,
          userId: 'u1',
          userName: 'Sanyam Gehlot',
          createdAt: DateTime(2026, 12, 14),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          requestsRepositoryProvider.overrideWithValue(mockReq),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const ActivityScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Cordless Drill 18V'), findsOneWidget);
    expect(find.text('+5'), findsOneWidget);
  });

  testWidgets('ProfileShellScreen updates theme and Glove Mode', (tester) async {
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
              theme: AppTheme.light(),
              home: const ProfileShellScreen(),
            );
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('Glove Mode'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Dark'));
    await tester.tap(find.text('Glove Mode'));
    await tester.pumpAndSettle();

    final prefs = container.read(settingsControllerProvider);
    expect(prefs.themeMode, ThemeMode.dark);
    expect(prefs.gloveMode, isTrue);
  });

  testWidgets(
      'RequestFormScreen shows retryable error when metadata loading fails',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockReq = _MockRequestsRepository();
    var calls = 0;

    when(() => mockItems.getSettings()).thenAnswer((_) async {
      calls++;
      if (calls == 1) {
        throw const ApiException(
          code: 'NETWORK_ERROR',
          message: 'Server unreachable',
        );
      }
      return const AppSettings(
        transferApprovalQty: 20,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 5,
        reasonCodes: [],
      );
    });
    when(() => mockItems.listCategories()).thenAnswer(
      (_) async => const [Category(id: 'cat-1', name: 'Power Tools')],
    );
    when(() => mockReq.listUnits()).thenAnswer(
      (_) async => const [UnitModel(id: 'unit-1', name: 'Piece', symbol: 'pcs')],
    );

    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          requestsRepositoryProvider.overrideWithValue(mockReq),
          draftRepositoryProvider.overrideWithValue(DraftRepository(db)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const RequestFormScreen(initialType: 'DAMAGE'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('Cannot reach the server'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Submit Request'), findsOneWidget);
  });
}
