import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/alerts/presentation/alerts_screen.dart';
import '../../features/auth/domain/auth_state.dart';
import '../../features/auth/presentation/auth_controller.dart';
import '../../features/auth/presentation/change_password_screen.dart';
import '../../features/auth/presentation/location_select_screen.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/home/presentation/home_screen.dart';
import '../../features/items/presentation/inventory_screen.dart';
import '../../features/profile/presentation/profile_shell_screen.dart';
import '../../features/requests/presentation/activity_screen.dart';
import '../../features/requests/presentation/my_requests_screen.dart';
import '../../features/requests/presentation/request_form_screen.dart';
import '../../features/scan/presentation/scan_screen.dart';
import '../../features/stock_in/presentation/receive_screen.dart';
import '../../features/stock_out/presentation/issue_screen.dart';
import '../../features/tasks/presentation/tasks_screen.dart';
import '../../features/transfer/presentation/bin_move_screen.dart';
import '../../features/transfer/presentation/transfer_receive_screen.dart';
import '../../features/transfer/presentation/transfer_send_screen.dart';
import '../../features/transfer/presentation/transfers_screen.dart';
import '../../shared/widgets/widgets.dart';

final routerProvider = Provider<GoRouter>((ref) {
  final notifier = _RouterRefreshNotifier(ref);
  ref.onDispose(notifier.dispose);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: notifier,
    redirect: (context, state) {
      final authState = ref.read(authControllerProvider);
      final location = state.matchedLocation;

      if (authState.status == AuthStatus.initial) {
        return location == '/splash' ? null : '/splash';
      }

      if (authState.status == AuthStatus.unauthenticated) {
        return location == '/login' ? null : '/login';
      }

      if (authState.status == AuthStatus.mustChangePassword) {
        return location == '/change-password' ? null : '/change-password';
      }

      if (authState.status == AuthStatus.needsLocation) {
        return location == '/location-select' ? null : '/location-select';
      }

      if (authState.status == AuthStatus.authenticated) {
        const authOnlyRoutes = {'/splash', '/login', '/change-password'};
        if (authOnlyRoutes.contains(location)) {
          return '/home';
        }
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/splash',
        builder: (_, _) => const AppBackdrop(
          child: Scaffold(
            body: Center(child: CircularProgressIndicator()),
          ),
        ),
      ),
      GoRoute(
        path: '/login',
        builder: (_, _) => const LoginScreen(),
      ),
      GoRoute(
        path: '/change-password',
        builder: (_, _) => const ChangePasswordScreen(),
      ),
      GoRoute(
        path: '/location-select',
        builder: (_, _) => const LocationSelectScreen(),
      ),
      GoRoute(
        path: '/stock-in',
        builder: (_, state) => ReceiveScreen(
          initialCode: state.uri.queryParameters['sku'],
        ),
      ),
      GoRoute(
        path: '/stock-out',
        builder: (_, state) => IssueScreen(
          initialCode: state.uri.queryParameters['sku'],
        ),
      ),
      GoRoute(
        path: '/transfers',
        builder: (_, _) => const TransfersScreen(),
      ),
      GoRoute(
        path: '/transfers/new',
        builder: (_, _) => const TransferSendScreen(),
      ),
      GoRoute(
        path: '/transfers/:id/receive',
        builder: (_, state) => TransferReceiveScreen(
          transferId: state.pathParameters['id']!,
        ),
      ),
      GoRoute(
        path: '/bin-move',
        builder: (_, state) => BinMoveScreen(
          initialSku: state.uri.queryParameters['sku'],
        ),
      ),
      GoRoute(
        path: '/requests',
        builder: (_, _) => const MyRequestsScreen(),
      ),
      GoRoute(
        path: '/requests/new',
        builder: (_, state) => RequestFormScreen(
          initialType: state.uri.queryParameters['type'],
          initialSku: state.uri.queryParameters['sku'],
          initialBarcode: state.uri.queryParameters['barcode'],
        ),
      ),
      GoRoute(
        path: '/requests/:id/edit',
        builder: (_, state) => RequestFormScreen(
          requestId: state.pathParameters['id'],
        ),
      ),
      GoRoute(
        path: '/activity',
        builder: (_, _) => const ActivityScreen(),
      ),
      GoRoute(
        path: '/alerts',
        builder: (_, _) => const AlertsScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return AppShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/home',
                builder: (_, _) => const HomeScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/tasks',
                builder: (_, _) => const TasksScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/scan',
                builder: (_, _) => const ScanScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/inventory',
                builder: (_, _) => const InventoryScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profile',
                builder: (_, _) => const ProfileShellScreen(),
              ),
            ],
          ),
        ],
      ),
    ],
  );
});

class _RouterRefreshNotifier extends ChangeNotifier {
  _RouterRefreshNotifier(Ref ref) {
    _sub = ref.listen<AuthState>(
      authControllerProvider,
      (_, _) => notifyListeners(),
    );
  }

  late final ProviderSubscription<AuthState> _sub;

  @override
  void dispose() {
    _sub.close();
    super.dispose();
  }
}
