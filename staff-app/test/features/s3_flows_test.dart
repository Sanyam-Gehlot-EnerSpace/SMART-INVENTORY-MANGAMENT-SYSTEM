import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/models/master_data.dart';
import 'package:staff_app/core/network/api_exception.dart';
import 'package:staff_app/core/network/undo_send_service.dart';
import 'package:staff_app/core/storage/app_database.dart';
import 'package:staff_app/core/storage/draft_repository.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/items/data/items_repository.dart';
import 'package:staff_app/features/items/domain/item.dart';
import 'package:staff_app/features/items/domain/stock_level.dart';
import 'package:staff_app/features/items/presentation/inventory_controller.dart';
import 'package:staff_app/features/stock_in/data/stock_in_repository.dart';
import 'package:staff_app/features/stock_in/presentation/receive_screen.dart';
import 'package:staff_app/features/stock_out/data/stock_out_repository.dart';
import 'package:staff_app/features/stock_out/presentation/issue_screen.dart';
import 'package:staff_app/features/transfer/data/transfer_repository.dart';
import 'package:staff_app/features/transfer/domain/transfer.dart';
import 'package:staff_app/features/transfer/presentation/bin_move_screen.dart';
import 'package:staff_app/features/transfer/presentation/transfer_receive_screen.dart';
import 'package:staff_app/features/transfer/presentation/transfer_send_screen.dart';
import 'package:staff_app/features/transfer/presentation/transfers_screen.dart';
import 'package:staff_app/shared/widgets/widgets.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

class _MockItemsRepository extends Mock implements ItemsRepository {}

class _MockStockInRepository extends Mock implements StockInRepository {}

class _MockStockOutRepository extends Mock implements StockOutRepository {}

class _MockTransferRepository extends Mock implements TransferRepository {}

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
  stock: const [
    StockLevel(
      itemId: 'item-1',
      itemName: 'Cordless Drill 18V',
      sku: 'SKU-001',
      locationId: 'loc-1',
      binId: 'bin-1',
      binCode: 'A-01-01',
      unitSymbol: 'pcs',
      onHand: 10,
      reserved: 0,
      available: 10,
      damaged: 0,
      inTransit: 0,
      health: StockHealth.healthy,
    ),
  ],
);

void main() {
  testWidgets('ReceiveScreen posts /stock/in with Idempotency-Key after flush',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockIn = _MockStockInRepository();
    final undo = UndoSendService(
      delay: const Duration(seconds: 10),
      observeLifecycle: false,
    );

    when(() => mockItems.listBins('loc-1')).thenAnswer(
      (_) async => const [Bin(id: 'bin-1', locationId: 'loc-1', code: 'A-01-01')],
    );
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(
      () => mockIn.postStockIn(
        locationId: 'loc-1',
        lines: any(named: 'lines'),
        note: any(named: 'note'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer((_) async => const []);

    final recDb = AppDatabase(NativeDatabase.memory());
    addTearDown(recDb.close);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          stockInRepositoryProvider.overrideWithValue(mockIn),
          undoSendServiceProvider.overrideWithValue(undo),
          draftRepositoryProvider.overrideWithValue(DraftRepository(recDb)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const ReceiveScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).first, 'SKU-001');
    await tester.tap(find.text('Add'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));

    expect(find.text('Cordless Drill 18V'), findsOneWidget);
    await tester.tap(find.text('Review Receipt'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Confirm Receipt'));
    await tester.pump();

    expect(undo.hasPending, isTrue);
    final confirmBtn = tester.widget<PillButton>(
      find.widgetWithText(PillButton, 'Confirm Receipt'),
    );
    expect(confirmBtn.onPressed, isNull);
    await tester.tap(find.widgetWithText(PillButton, 'Confirm Receipt'));
    await tester.pump();
    await undo.flushNow();

    verify(
      () => mockIn.postStockIn(
        locationId: 'loc-1',
        lines: any(named: 'lines'),
        note: any(named: 'note'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).called(1);
    undo.dispose();
  });

  testWidgets('IssueScreen displays INSUFFICIENT_STOCK and retries with same key',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockOut = _MockStockOutRepository();
    final undo = UndoSendService(
      delay: const Duration(seconds: 10),
      observeLifecycle: false,
    );
    final seenKeys = <String>[];

    when(() => mockItems.getSettings()).thenAnswer(
      (_) async => const AppSettings(
        transferApprovalQty: 20,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 3,
        reasonCodes: [
          ReasonCode(code: 'CUSTOMER_ORDER', label: 'Customer Order', appliesTo: ['OUT']),
        ],
      ),
    );
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(
      () => mockOut.postStockOut(
        locationId: 'loc-1',
        lines: any(named: 'lines'),
        purpose: IssuePurpose.sale,
        reasonCode: any(named: 'reasonCode'),
        note: any(named: 'note'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer((inv) async {
      seenKeys.add(inv.namedArguments[#idempotencyKey] as String);
      throw const ApiException(
        code: 'INSUFFICIENT_STOCK',
        message: 'Insufficient stock',
        statusCode: 409,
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
          stockOutRepositoryProvider.overrideWithValue(mockOut),
          undoSendServiceProvider.overrideWithValue(undo),
          draftRepositoryProvider.overrideWithValue(DraftRepository(db)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const IssueScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).first, 'SKU-001');
    await tester.tap(find.text('Add'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));

    await tester.scrollUntilVisible(
      find.text('Confirm Issue'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Confirm Issue'));
    await tester.pump();
    await undo.flushNow();
    await tester.pump();

    await tester.drag(find.byType(ListView), const Offset(0, 500));
    await tester.pumpAndSettle();
    expect(
      find.text('Insufficient available stock for this operation.'),
      findsOneWidget,
    );
    expect(find.text('Retry'), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pump();

    expect(seenKeys.length, 2);
    expect(seenKeys[0], seenKeys[1]);
    undo.dispose();
  });

  testWidgets('BinMoveScreen and TransferReceiveScreen schedule S3 commits',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockTransfer = _MockTransferRepository();
    final undo = UndoSendService(
      delay: const Duration(seconds: 10),
      observeLifecycle: false,
    );

    when(() => mockItems.listBins('loc-1')).thenAnswer(
      (_) async => const [
        Bin(id: 'bin-1', locationId: 'loc-1', code: 'A-01-01'),
        Bin(id: 'bin-2', locationId: 'loc-1', code: 'A-01-02'),
      ],
    );
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(
      () => mockTransfer.postBinMove(
        locationId: 'loc-1',
        itemId: 'item-1',
        fromBinId: 'bin-1',
        toBinId: 'bin-2',
        qty: 1,
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer((_) async => const []);
    when(() => mockTransfer.getTransfer('trf-1')).thenAnswer(
      (_) async => Transfer(
        id: 'trf-1',
        number: 'TRF-2026-0001',
        fromLocationId: 'loc-2',
        toLocationId: 'loc-1',
        status: TransferStatus.inTransit,
        lines: const [
          TransferLine(
            itemId: 'item-1',
            itemName: 'Cordless Drill 18V',
            sentQty: 5,
          ),
        ],
        createdByName: 'Admin',
        createdAt: DateTime(2026, 12, 14),
      ),
    );
    when(
      () => mockTransfer.receiveTransfer(
        transferId: 'trf-1',
        lines: any(named: 'lines'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer(
      (_) async => Transfer(
        id: 'trf-1',
        number: 'TRF-2026-0001',
        fromLocationId: 'loc-2',
        toLocationId: 'loc-1',
        status: TransferStatus.received,
        lines: const [],
        createdByName: 'Admin',
        createdAt: DateTime(2026, 12, 14),
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          transferRepositoryProvider.overrideWithValue(mockTransfer),
          undoSendServiceProvider.overrideWithValue(undo),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const BinMoveScreen(initialSku: 'SKU-001'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('To Bin').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('A-01-02').last);
    await tester.pumpAndSettle();

    await tester.tap(find.text('Move Stock'));
    await tester.pump();
    await undo.flushNow();

    verify(
      () => mockTransfer.postBinMove(
        locationId: 'loc-1',
        itemId: 'item-1',
        fromBinId: 'bin-1',
        toBinId: 'bin-2',
        qty: 1,
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).called(1);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          transferRepositoryProvider.overrideWithValue(mockTransfer),
          undoSendServiceProvider.overrideWithValue(undo),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const TransferReceiveScreen(transferId: 'trf-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('TRF-2026-0001'), findsOneWidget);
    await tester.tap(find.text('Confirm Receipt'));
    await tester.pump();
    await undo.flushNow();

    verify(
      () => mockTransfer.receiveTransfer(
        transferId: 'trf-1',
        lines: any(named: 'lines'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).called(1);
    undo.dispose();
  });

  testWidgets(
      'TransferSendScreen loads destination locations via purpose=destination (R1)',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockTransfer = _MockTransferRepository();
    final undo = UndoSendService(
      delay: const Duration(seconds: 10),
      observeLifecycle: false,
    );
    const destLoc = Location(
      id: 'loc-2',
      name: 'Branch Store',
      code: 'BR-01',
      type: LocationType.store,
      active: true,
      allowNegative: false,
    );

    when(() => mockTransfer.listDestinationLocations())
        .thenAnswer((_) async => const [_loc1, destLoc]);
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(
      () => mockTransfer.createTransfer(
        fromLocationId: 'loc-1',
        toLocationId: 'loc-2',
        lines: any(named: 'lines'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer(
      (_) async => Transfer(
        id: 'trf-2',
        number: 'TRF-2026-0002',
        fromLocationId: 'loc-1',
        toLocationId: 'loc-2',
        status: TransferStatus.inTransit,
        lines: const [],
        createdByName: 'Sanyam Gehlot',
        createdAt: DateTime(2026, 12, 14),
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          transferRepositoryProvider.overrideWithValue(mockTransfer),
          undoSendServiceProvider.overrideWithValue(undo),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const TransferSendScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Branch Store (BR-01)').last);
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).first, 'SKU-001');
    await tester.tap(find.text('Add'));
    await tester.pumpAndSettle();

    final sendBtn = find.widgetWithText(PillButton, 'Send Transfer');
    await tester.ensureVisible(sendBtn);
    await tester.tap(sendBtn);
    await tester.pump();
    await undo.flushNow();

    verify(
      () => mockTransfer.createTransfer(
        fromLocationId: 'loc-1',
        toLocationId: 'loc-2',
        lines: any(named: 'lines'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).called(1);
    undo.dispose();
  });

  testWidgets('TransfersScreen filters by direction (All, Incoming, Outgoing)',
      (tester) async {
    final mockTransfer = _MockTransferRepository();
    when(
      () => mockTransfer.listTransfers(
        locationId: 'loc-1',
        direction: any(named: 'direction'),
      ),
    ).thenAnswer((inv) async {
      final dir = inv.namedArguments[#direction] as String?;
      return [
        Transfer(
          id: 'trf-${dir ?? 'all'}',
          number: dir == 'in'
              ? 'TRF-IN-001'
              : dir == 'out'
                  ? 'TRF-OUT-001'
                  : 'TRF-ALL-001',
          fromLocationId: 'loc-1',
          toLocationId: 'loc-2',
          status: TransferStatus.inTransit,
          lines: const [],
          createdByName: 'Sanyam Gehlot',
          createdAt: DateTime(2026, 12, 14),
        ),
      ];
    });

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
          transferRepositoryProvider.overrideWithValue(mockTransfer),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const TransfersScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('TRF-ALL-001'), findsOneWidget);

    await tester.tap(find.text('Incoming'));
    await tester.pumpAndSettle();
    expect(find.text('TRF-IN-001'), findsOneWidget);

    await tester.tap(find.text('Outgoing'));
    await tester.pumpAndSettle();
    expect(find.text('TRF-OUT-001'), findsOneWidget);

    verify(
      () => mockTransfer.listTransfers(locationId: 'loc-1', direction: 'in'),
    ).called(1);
    verify(
      () => mockTransfer.listTransfers(locationId: 'loc-1', direction: 'out'),
    ).called(1);
  });

  testWidgets(
      'IssueScreen retries same body+key after timeout and uses new key after 409 + edit',
      (tester) async {
    final mockItems = _MockItemsRepository();
    final mockOut = _MockStockOutRepository();
    final undo = UndoSendService(
      delay: const Duration(seconds: 10),
      observeLifecycle: false,
    );
    final seenNotes = <String?>[];
    final seenKeys = <String>[];
    var call = 0;

    when(() => mockItems.getSettings()).thenAnswer(
      (_) async => const AppSettings(
        transferApprovalQty: 20,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 3,
        reasonCodes: [
          ReasonCode(
            code: 'CUSTOMER_ORDER',
            label: 'Customer Order',
            appliesTo: ['OUT'],
          ),
        ],
      ),
    );
    when(() => mockItems.lookupByCode('SKU-001'))
        .thenAnswer((_) async => _lookup);
    when(
      () => mockOut.postStockOut(
        locationId: 'loc-1',
        lines: any(named: 'lines'),
        purpose: IssuePurpose.sale,
        reasonCode: any(named: 'reasonCode'),
        note: any(named: 'note'),
        idempotencyKey: any(named: 'idempotencyKey'),
      ),
    ).thenAnswer((inv) async {
      call++;
      seenNotes.add(inv.namedArguments[#note] as String?);
      seenKeys.add(inv.namedArguments[#idempotencyKey] as String);
      if (call == 1) {
        throw const ApiException(code: 'NETWORK_ERROR', message: 'Timeout');
      }
      if (call == 2) {
        throw const ApiException(
          code: 'INSUFFICIENT_STOCK',
          message: 'Insufficient stock',
          statusCode: 409,
        );
      }
      return const [];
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
          stockOutRepositoryProvider.overrideWithValue(mockOut),
          undoSendServiceProvider.overrideWithValue(undo),
          draftRepositoryProvider.overrideWithValue(DraftRepository(db)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const IssueScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).first, 'SKU-001');
    await tester.tap(find.text('Add'));
    await tester.pumpAndSettle();

    final noteField = find.descendant(
      of: find.byType(AppTextField),
      matching: find.byType(TextField),
    );
    await tester.ensureVisible(noteField);
    await tester.enterText(noteField, 'Initial timeout note');
    await tester.pumpAndSettle();

    final confirmBtn = find.widgetWithText(PillButton, 'Confirm Issue');
    Future<void> scrollAndTapConfirm() async {
      await tester.scrollUntilVisible(
        confirmBtn,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(confirmBtn);
      await tester.pumpAndSettle();
      await tester.tap(confirmBtn);
      await tester.pumpAndSettle();
    }

    await scrollAndTapConfirm();
    await undo.flushNow();
    await tester.pumpAndSettle();

    // 1. After timeout: editing note and tapping Confirm Issue still retries exact same body+key.
    await tester.scrollUntilVisible(
      noteField,
      -200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(noteField);
    await tester.enterText(noteField, 'Changed note');
    await tester.pumpAndSettle();

    await scrollAndTapConfirm();

    expect(seenKeys.length, 2);
    expect(seenKeys[1], seenKeys[0]);
    expect(seenNotes[0], 'Initial timeout note');
    expect(seenNotes[1], 'Initial timeout note');

    // 2. Call 2 returned 409 server rejection + form already has 'Changed note' != 'Initial timeout note' -> new key.
    await scrollAndTapConfirm();
    await undo.flushNow();
    await tester.pumpAndSettle();

    expect(seenKeys.length, 3);
    expect(seenKeys[2], isNot(seenKeys[0]));
    expect(seenNotes[2], 'Changed note');
    undo.dispose();
  });
}
