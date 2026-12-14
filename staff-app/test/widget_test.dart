import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_colors.dart';
import 'package:staff_app/core/theme/app_text.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/core/theme/app_tokens.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/home/data/home_repository.dart';
import 'package:staff_app/features/home/domain/home_data.dart';
import 'package:staff_app/features/home/presentation/home_controller.dart';
import 'package:staff_app/features/items/data/items_repository.dart';
import 'package:staff_app/features/items/presentation/inventory_controller.dart';
import 'package:staff_app/features/scan/data/camera_permission_service.dart';
import 'package:staff_app/features/scan/presentation/scan_screen.dart';
import 'package:staff_app/main.dart';
import 'package:staff_app/shared/widgets/app_shell.dart';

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

void main() {
  test('theme uses bundled PlusJakartaSans, JetBrainsMono, and §3 tokens', () {
    final light = AppTheme.light();
    expect(light.textTheme.bodyMedium?.fontFamily, 'PlusJakartaSans');
    expect(AppText.mono.fontFamily, 'JetBrainsMono');
    expect(AppRadius.card, 28.0);
    expect(AppRadius.inner, 20.0);
    expect(AppRadius.pill, 999.0);
    expect(light.extension<AppTokens>()?.brand, AppColors.brand500);
  });

  testWidgets('unauthenticated session shows LoginScreen', (tester) async {
    final mockRepo = _MockAuthRepository();
    final mockStorage = _MockTokenStorage();
    when(() => mockStorage.getAccessToken()).thenAnswer((_) async => null);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(mockRepo),
          tokenStorageProvider.overrideWithValue(mockStorage),
        ],
        child: const StaffApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Smart Inventory'), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
  });

  testWidgets('authenticated session renders 5-slot pill bar with raised Scan', (tester) async {
    final mockRepo = _MockAuthRepository();
    final mockStorage = _MockTokenStorage();
    final mockHome = _MockHomeRepository();
    final mockItems = _MockItemsRepository();
    final mockPerms = _MockPermissionService();
    when(() => mockStorage.getAccessToken())
        .thenAnswer((_) async => 'valid-token');
    when(() => mockStorage.getSelectedLocationId())
        .thenAnswer((_) async => _testLocation.id);
    when(() => mockRepo.getMe()).thenAnswer((_) async => _testUser);
    when(() => mockRepo.getLocations())
        .thenAnswer((_) async => [_testLocation]);
    when(() => mockHome.loadHome()).thenAnswer(
      (_) async => const HomeData(tasks: [], alerts: [], requests: []),
    );
    when(
      () => mockItems.listStock(
        locationId: any(named: 'locationId'),
        query: any(named: 'query'),
        health: any(named: 'health'),
      ),
    ).thenAnswer((_) async => const []);
    when(() => mockPerms.checkStatus())
        .thenAnswer((_) async => CameraPermissionState.prompt);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(mockRepo),
          tokenStorageProvider.overrideWithValue(mockStorage),
          homeRepositoryProvider.overrideWithValue(mockHome),
          itemsRepositoryProvider.overrideWithValue(mockItems),
          cameraPermissionServiceProvider.overrideWithValue(mockPerms),
        ],
        child: const StaffApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Quick Actions'), findsOneWidget);

    final navFinder = find.byType(FloatingPillNavBar);
    expect(navFinder, findsOneWidget);
    expect(
      find.descendant(of: navFinder, matching: find.bySemanticsLabel('Home')),
      findsAtLeastNWidgets(1),
    );
    expect(
      find.descendant(of: navFinder, matching: find.bySemanticsLabel('Tasks')),
      findsOneWidget,
    );
    final scanFinder =
        find.descendant(of: navFinder, matching: find.bySemanticsLabel('Scan'));
    expect(scanFinder, findsOneWidget);
    expect(
      find.descendant(
        of: navFinder,
        matching: find.bySemanticsLabel('Inventory'),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: navFinder,
        matching: find.bySemanticsLabel('Profile'),
      ),
      findsOneWidget,
    );

    final scanSize = tester.getSize(scanFinder);
    expect(scanSize.width, 64);
    expect(scanSize.height, 64);

    await tester.tap(scanFinder);
    await tester.pumpAndSettle();
    expect(find.text('Allow Camera'), findsOneWidget);

    await tester.tap(
      find.descendant(
        of: navFinder,
        matching: find.bySemanticsLabel('Profile'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sanyam Gehlot'), findsOneWidget);
    expect(find.text('WH-MAIN'), findsOneWidget);
    final codeWidget = tester.widget<Text>(find.text('WH-MAIN'));
    expect(codeWidget.style?.fontFamily, 'JetBrainsMono');
    await tester.scrollUntilVisible(
      find.text('Sign Out'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Sign Out'), findsOneWidget);
  });
}
