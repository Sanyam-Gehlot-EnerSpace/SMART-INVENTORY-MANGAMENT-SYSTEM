import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/features/alerts/data/alerts_repository.dart';
import 'package:staff_app/features/alerts/domain/app_notification.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/home/data/home_repository.dart';
import 'package:staff_app/features/home/domain/home_data.dart';
import 'package:staff_app/features/home/presentation/home_controller.dart';
import 'package:staff_app/features/home/presentation/home_screen.dart';

class _MockAlertsRepository extends Mock implements AlertsRepository {}

class _MockHomeRepository extends Mock implements HomeRepository {}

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
        selectedLocation: Location(
          id: 'loc-1',
          name: 'Main Warehouse',
          code: 'WH-MAIN',
          type: LocationType.warehouse,
          active: true,
          allowNegative: false,
        ),
      );
}

void main() {
  testWidgets(
      'AlertsUnreadController tracks unread badge, raises in-app banner on new arrivals, and decrements on markRead',
      (tester) async {
    final mockAlerts = _MockAlertsRepository();
    final mockHome = _MockHomeRepository();

    final initialAlert = AppNotification(
      id: 'n1',
      type: 'TRANSFER_INCOMING',
      title: 'Incoming transfer TRF-1',
      body: 'Dispatched from Store A',
      read: false,
      createdAt: DateTime(2026, 12, 15, 10, 0),
    );
    final newAlert = AppNotification(
      id: 'n2',
      type: 'LOW_STOCK',
      title: 'Low stock alert',
      body: 'Safety Helmet below reorder level',
      read: false,
      createdAt: DateTime(2026, 12, 15, 10, 5),
    );

    var pollCount = 0;
    when(() => mockAlerts.listNotifications(unreadOnly: true)).thenAnswer((_) async {
      pollCount++;
      if (pollCount == 1) return [initialAlert];
      return [newAlert, initialAlert];
    });
    when(() => mockAlerts.markRead('n2'))
        .thenAnswer((_) async => newAlert);
    when(() => mockHome.loadHome()).thenAnswer(
      (_) async => HomeData(tasks: const [], alerts: [initialAlert], requests: const []),
    );

    late ProviderContainer container;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(_TestAuthController.new),
          alertsRepositoryProvider.overrideWithValue(mockAlerts),
          homeRepositoryProvider.overrideWithValue(mockHome),
        ],
        child: Builder(
          builder: (context) {
            container = ProviderScope.containerOf(context);
            return const MaterialApp(home: HomeScreen());
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Baseline load sets count to 1 without surfacing a new banner.
    expect(container.read(alertsUnreadControllerProvider).unreadCount, 1);
    expect(container.read(alertsUnreadControllerProvider).bannerAlert, isNull);
    expect(find.text('1'), findsOneWidget);

    // Next poll sees n2 and surfaces in-app banner state + increments badge to 2.
    await container.read(alertsUnreadControllerProvider.notifier).pollNow();
    await tester.pump();
    expect(container.read(alertsUnreadControllerProvider).unreadCount, 2);
    expect(container.read(alertsUnreadControllerProvider).bannerAlert?.id, 'n2');

    // Marking n2 read decrements count and clears banner.
    await container.read(alertsUnreadControllerProvider.notifier).markRead('n2');
    await tester.pump();
    expect(container.read(alertsUnreadControllerProvider).unreadCount, 1);
    expect(container.read(alertsUnreadControllerProvider).bannerAlert, isNull);

    // Flush banner auto-dismiss timer cleanly before teardown.
    await tester.pump(const Duration(seconds: 6));
  });
}
