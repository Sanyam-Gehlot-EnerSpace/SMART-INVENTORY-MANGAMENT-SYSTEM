import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/features/alerts/domain/app_notification.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/auth/presentation/login_screen.dart';
import 'package:staff_app/features/home/data/home_repository.dart';
import 'package:staff_app/features/home/domain/home_data.dart';
import 'package:staff_app/features/home/presentation/home_controller.dart';
import 'package:staff_app/features/home/presentation/home_screen.dart';
import 'package:staff_app/features/items/data/items_repository.dart';
import 'package:staff_app/features/items/domain/item.dart';
import 'package:staff_app/features/items/domain/stock_level.dart';
import 'package:staff_app/features/items/presentation/inventory_controller.dart';
import 'package:staff_app/features/items/presentation/inventory_screen.dart';
import 'package:staff_app/features/items/presentation/item_sheet.dart';
import 'package:staff_app/features/profile/presentation/profile_shell_screen.dart';
import 'package:staff_app/features/requests/domain/inventory_request.dart';
import 'package:staff_app/features/tasks/domain/task_item.dart';
import 'package:staff_app/features/tasks/presentation/tasks_screen.dart';
import 'package:staff_app/features/transfer/data/transfer_repository.dart';
import 'package:staff_app/features/transfer/domain/transfer.dart';
import 'package:staff_app/features/transfer/presentation/transfer_receive_screen.dart';
import 'package:staff_app/shared/widgets/app_shell.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

class _MockHomeRepository extends Mock implements HomeRepository {}

class _MockItemsRepository extends Mock implements ItemsRepository {}

class _MockTransferRepository extends Mock implements TransferRepository {}

const _loc1 = Location(
  id: 'loc-1',
  name: 'North Regional Distribution Warehouse Facility',
  code: 'WH-NORTH-01',
  type: LocationType.warehouse,
  active: true,
  allowNegative: false,
);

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

void main() {
  final homeData = HomeData(
    tasks: [
      TaskItem(
        id: 't1',
        type: TaskType.receiveTransfer,
        refId: 'tr-1',
        title: 'Receive Incoming Transfer TR-2026-0099 from Central Hub',
        locationId: 'loc-1',
        itemCount: 12,
        priority: TaskPriority.high,
        createdAt: DateTime(2026, 12, 14),
      ),
    ],
    alerts: [
      AppNotification(
        id: 'a1',
        type: 'LOW_STOCK',
        title: 'Low stock on Cordless Hammer Drill 18V Brushless',
        body: 'Remaining quantity 2 pcs at A1-04-B2.',
        read: false,
        createdAt: DateTime(2026, 12, 14),
      ),
    ],
    requests: [
      InventoryRequest(
        id: 'r1',
        type: 'ADJUSTMENT',
        status: 'SENT_BACK',
        locationId: 'loc-1',
        note: 'Verify physical cycle count before supervisor approval',
        photoUrls: const [],
        createdAt: DateTime(2026, 12, 14),
      ),
    ],
  );

  const sampleLevels = [
    StockLevel(
      itemId: 'item-1',
      itemName: 'Cordless Hammer Drill 18V Brushless Heavy Duty',
      sku: 'SKU-DRILL-18V-PRO',
      locationId: 'loc-1',
      locationName: 'North Regional Warehouse',
      binCode: 'BIN-A1-04',
      unitSymbol: 'pcs',
      onHand: 18,
      reserved: 3,
      available: 15,
      damaged: 1,
      inTransit: 4,
      reorderLevel: 10,
      health: StockHealth.low,
    ),
  ];

  const sampleLookup = ItemLookupResult(
    item: Item(
      id: 'item-1',
      sku: 'SKU-DRILL-18V-PRO',
      name: 'Cordless Hammer Drill 18V Brushless Heavy Duty',
      barcode: '8901234567890',
      categoryId: 'cat-1',
      unitId: 'unit-1',
      archived: false,
    ),
    stock: sampleLevels,
  );

  final sampleTransfer = Transfer(
    id: 'tr-1',
    number: 'TR-2026-0099-WEST',
    fromLocationId: 'loc-2',
    toLocationId: 'loc-1',
    status: TransferStatus.inTransit,
    lines: const [
      TransferLine(
        itemId: 'item-1',
        itemName: 'Cordless Hammer Drill 18V Brushless Heavy Duty',
        sentQty: 12,
      ),
    ],
    createdByName: 'Ugam Admin',
    createdAt: DateTime(2026, 12, 14),
  );

  Widget wrapCompact(
    Widget child, {
    required _MockHomeRepository homeRepo,
    required _MockItemsRepository itemsRepo,
    required _MockTransferRepository transferRepo,
    Size surfaceSize = const Size(320, 568),
    double textScale = 2.0,
    bool disableAnimations = false,
  }) {
    return ProviderScope(
      overrides: [
        authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
        tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
        authControllerProvider.overrideWith(_TestAuthController.new),
        homeRepositoryProvider.overrideWithValue(homeRepo),
        itemsRepositoryProvider.overrideWithValue(itemsRepo),
        transferRepositoryProvider.overrideWithValue(transferRepo),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        home: MediaQuery(
          data: MediaQueryData(
            size: surfaceSize,
            textScaler: TextScaler.linear(textScale),
            disableAnimations: disableAnimations,
          ),
          child: child,
        ),
      ),
    );
  }

  testWidgets(
      'Screens and FloatingPillNavBar render without overflow at 320px width and 200% text scaling',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 568));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    final homeRepo = _MockHomeRepository();
    final itemsRepo = _MockItemsRepository();
    final transferRepo = _MockTransferRepository();
    when(() => homeRepo.loadHome()).thenAnswer((_) async => homeData);
    when(
      () => itemsRepo.listStock(
        locationId: any(named: 'locationId'),
        categoryId: any(named: 'categoryId'),
        query: any(named: 'query'),
        health: any(named: 'health'),
      ),
    ).thenAnswer((_) async => sampleLevels);
    when(() => itemsRepo.listCategories()).thenAnswer((_) async => const []);
    when(() => itemsRepo.listItemMovements('item-1'))
        .thenAnswer((_) async => const []);
    when(() => transferRepo.getTransfer('tr-1'))
        .thenAnswer((_) async => sampleTransfer);

    final screens = <Widget>[
      const LoginScreen(),
      const HomeScreen(),
      const TasksScreen(),
      const InventoryScreen(),
      const ItemSheet(lookup: sampleLookup),
      const TransferReceiveScreen(transferId: 'tr-1'),
      const ProfileShellScreen(),
      Scaffold(
        body: const SizedBox.expand(),
        bottomNavigationBar: FloatingPillNavBar(
          currentIndex: 0,
          tabs: const [
            ShellTab(icon: Icons.home_outlined, activeIcon: Icons.home_rounded, label: 'Home'),
            ShellTab(icon: Icons.checklist_outlined, activeIcon: Icons.checklist_rounded, label: 'Tasks'),
            ShellTab(icon: Icons.qr_code_scanner_outlined, activeIcon: Icons.qr_code_scanner_rounded, label: 'Scan'),
            ShellTab(icon: Icons.inventory_2_outlined, activeIcon: Icons.inventory_2_rounded, label: 'Inventory'),
            ShellTab(icon: Icons.person_outline_rounded, activeIcon: Icons.person_rounded, label: 'Profile'),
          ],
          onSelect: (_) {},
        ),
      ),
    ];

    for (final screen in screens) {
      await tester.pumpWidget(
        wrapCompact(
          screen,
          homeRepo: homeRepo,
          itemsRepo: itemsRepo,
          transferRepo: transferRepo,
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets(
      'Tablet width (800x1200) centers content and reduced motion resolves durations to Duration.zero',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(800, 1200));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    final homeRepo = _MockHomeRepository();
    final itemsRepo = _MockItemsRepository();
    final transferRepo = _MockTransferRepository();
    when(() => homeRepo.loadHome()).thenAnswer((_) async => homeData);

    late Duration resolvedMotion;
    late double resolvedHorizontalPadding;

    await tester.pumpWidget(
      wrapCompact(
        Builder(
          builder: (context) {
            resolvedMotion =
                AppTheme.motionDuration(context, AppTheme.motionBase);
            resolvedHorizontalPadding = AppTheme.horizontalPadding(context);
            return const HomeScreen();
          },
        ),
        homeRepo: homeRepo,
        itemsRepo: itemsRepo,
        transferRepo: transferRepo,
        surfaceSize: const Size(800, 1200),
        textScale: 1.0,
        disableAnimations: true,
      ),
    );
    await tester.pumpAndSettle();

    expect(resolvedMotion, Duration.zero);
    expect(resolvedHorizontalPadding, 60.0);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
      'FloatingPillNavBar is icons-only with dock magnifier (1.4x selected, 1.15x neighbour), semantics, tooltips, and drag support',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(360, 800));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    const tabs = [
      ShellTab(
          icon: Icons.home_outlined, activeIcon: Icons.home_rounded, label: 'Home'),
      ShellTab(
          icon: Icons.checklist_outlined,
          activeIcon: Icons.checklist_rounded,
          label: 'Tasks'),
      ShellTab(
          icon: Icons.qr_code_scanner_outlined,
          activeIcon: Icons.qr_code_scanner_rounded,
          label: 'Scan'),
      ShellTab(
          icon: Icons.inventory_2_outlined,
          activeIcon: Icons.inventory_2_rounded,
          label: 'Inventory'),
      ShellTab(
          icon: Icons.person_outline_rounded,
          activeIcon: Icons.person_rounded,
          label: 'Profile'),
    ];

    int? selectedByDrag;

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.dark(),
        home: MediaQuery(
          data: const MediaQueryData(size: Size(360, 800)),
          child: Scaffold(
            body: const SizedBox.expand(),
            bottomNavigationBar: FloatingPillNavBar(
              currentIndex: 0,
              tabs: tabs,
              onSelect: (index) => selectedByDrag = index,
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final navFinder = find.byType(FloatingPillNavBar);
    expect(navFinder, findsOneWidget);
    // Icons only: no visible Text labels rendered inside nav bar.
    expect(find.descendant(of: navFinder, matching: find.byType(Text)), findsNothing);
    // No BackdropFilter anywhere in nav bar.
    expect(find.descendant(of: navFinder, matching: find.byType(BackdropFilter)), findsNothing);

    // Tooltips and Semantics preserved for all 5 slots.
    for (final tab in tabs) {
      expect(
        find.descendant(of: navFinder, matching: find.bySemanticsLabel(tab.label)),
        findsAtLeastNWidgets(1),
      );
      expect(
        find.descendant(of: navFinder, matching: find.byTooltip(tab.label)),
        findsOneWidget,
      );
    }

    // Selected slot (0) scales to 1.4x, neighbour (1) scales to 1.15x, slot 3 stays 1.0x.
    final scales = tester
        .widgetList<AnimatedScale>(
          find.descendant(of: navFinder, matching: find.byType(AnimatedScale)),
        )
        .map((w) => w.scale)
        .toList();
    expect(scales[0], closeTo(1.4, 0.01));
    expect(scales[1], closeTo(1.15, 0.01));
    expect(scales[2], closeTo(1.0, 0.01));

    // Drag across the bar from left to right selects Profile (4).
    final rect = tester.getRect(navFinder);
    await tester.dragFrom(
      Offset(rect.left + 40, rect.center.dy),
      Offset(rect.width - 80, 0),
    );
    await tester.pumpAndSettle();
    expect(selectedByDrag, 4);
    expect(tester.takeException(), isNull);
  });
}
