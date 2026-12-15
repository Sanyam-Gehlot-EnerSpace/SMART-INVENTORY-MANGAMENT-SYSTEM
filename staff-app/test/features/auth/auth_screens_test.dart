import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/auth/presentation/change_password_screen.dart';
import 'package:staff_app/features/auth/presentation/location_select_screen.dart';
import 'package:staff_app/features/auth/presentation/login_screen.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

const _baseUser = User(
  id: 'u1',
  name: 'Sanyam Gehlot',
  email: 'staff@smartinventory.local',
  role: Role.staff,
  status: UserStatus.active,
  mustChangePassword: true,
  permissions: Permissions(
    viewCost: false,
    editItems: false,
    createTransfers: true,
    exportData: false,
    printLabels: true,
    approveSmallAdjustments: false,
    approvalLimitQty: 5,
  ),
  locationIds: [],
);

class _FakeAuthController extends AuthController {
  _FakeAuthController(this._initial);

  final AuthState _initial;
  bool logoutCalled = false;
  bool refreshCalled = false;
  String? verifiedOtpCode;

  @override
  AuthState build() => _initial;

  @override
  Future<bool> verifyTwoFactor({required String code}) async {
    verifiedOtpCode = code;
    state = state.copyWith(clearTwoFactorChallenge: true);
    return true;
  }

  @override
  Future<void> logout() async {
    logoutCalled = true;
  }

  @override
  Future<void> refreshLocations() async {
    refreshCalled = true;
  }

  @override
  Future<void> selectLocation(Location location) async {
    state = state.copyWith(
      status: AuthStatus.authenticated,
      selectedLocation: location,
    );
  }
}

void main() {
  testWidgets(
      'ChangePasswordScreen renders password rules and Sign Out escape hatch',
      (tester) async {
    final fakeAuth = _FakeAuthController(
      const AuthState(
        status: AuthStatus.mustChangePassword,
        user: _baseUser,
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(() => fakeAuth),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const ChangePasswordScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Change Password'), findsOneWidget);
    expect(find.text('Set a new password to continue'), findsOneWidget);
    expect(find.byTooltip('Sign Out'), findsOneWidget);

    await tester.tap(find.byTooltip('Sign Out'));
    await tester.pumpAndSettle();
    expect(fakeAuth.logoutCalled, isTrue);
  });

  testWidgets('LocationSelectScreen shows empty state when no locations',
      (tester) async {
    final fakeAuth = _FakeAuthController(
      const AuthState(
        status: AuthStatus.needsLocation,
        user: _baseUser,
        locations: [],
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(() => fakeAuth),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const LocationSelectScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('No assigned locations'), findsOneWidget);
    expect(find.text('Refresh'), findsOneWidget);

    await tester.tap(find.text('Refresh'));
    await tester.pumpAndSettle();
    expect(fakeAuth.refreshCalled, isTrue);
  });

  testWidgets('LocationSelectScreen pops back after selecting location when pushed',
      (tester) async {
    const loc = Location(
      id: 'loc-1',
      name: 'Main Warehouse',
      code: 'WH-MAIN',
      type: LocationType.warehouse,
      active: true,
      allowNegative: false,
    );
    final fakeAuth = _FakeAuthController(
      AuthState(
        status: AuthStatus.authenticated,
        user: _baseUser.copyWith(mustChangePassword: false),
        locations: const [loc],
        selectedLocation: loc,
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(() => fakeAuth),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: ElevatedButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const LocationSelectScreen(),
                    ),
                  ),
                  child: const Text('Switch'),
                ),
              ),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Switch'));
    await tester.pumpAndSettle();
    expect(find.text('Main Warehouse'), findsOneWidget);

    await tester.tap(find.text('Main Warehouse'));
    await tester.pumpAndSettle();
    expect(find.text('Switch'), findsOneWidget);
  });

  testWidgets('LoginScreen displays OTP verification step during 2FA challenge',
      (tester) async {
    final fakeAuth = _FakeAuthController(
      const AuthState(
        status: AuthStatus.unauthenticated,
        twoFactorChallengeToken: 'chal_widget_1',
      ),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_MockAuthRepository()),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(() => fakeAuth),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const LoginScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Two-Factor Verification'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), '654321');
    await tester.tap(find.text('Verify & Sign In'));
    await tester.pumpAndSettle();

    expect(fakeAuth.verifiedOtpCode, '654321');
  });
}
