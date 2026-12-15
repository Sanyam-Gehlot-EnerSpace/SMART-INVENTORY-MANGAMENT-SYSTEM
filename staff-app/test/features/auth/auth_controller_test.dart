import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/network/api_exception.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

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
  late _MockAuthRepository mockRepo;
  late _MockTokenStorage mockStorage;
  late ProviderContainer container;

  setUp(() {
    mockRepo = _MockAuthRepository();
    mockStorage = _MockTokenStorage();
    when(() => mockStorage.saveSelectedLocationId(any()))
        .thenAnswer((_) async {});
    container = ProviderContainer(
      overrides: [
        authRepositoryProvider.overrideWithValue(mockRepo),
        tokenStorageProvider.overrideWithValue(mockStorage),
      ],
    );
  });

  tearDown(() => container.dispose());

  test('login with mustChangePassword routes to mustChangePassword state', () async {
    when(
      () => mockRepo.login(
        identifier: 'staff@smartinventory.local',
        password: 'temp',
      ),
    ).thenAnswer((_) async => _testUser.copyWith(mustChangePassword: true));

    final controller = container.read(authControllerProvider.notifier);
    final ok = await controller.login(
      identifier: 'staff@smartinventory.local',
      password: 'temp',
    );

    expect(ok, isTrue);
    expect(
      container.read(authControllerProvider).status,
      AuthStatus.mustChangePassword,
    );
  });

  test('login + selectLocation transitions to authenticated', () async {
    when(
      () => mockRepo.login(
        identifier: 'staff@smartinventory.local',
        password: 'pass',
      ),
    ).thenAnswer((_) async => _testUser);
    when(() => mockRepo.getLocations())
        .thenAnswer((_) async => [_testLocation]);

    final controller = container.read(authControllerProvider.notifier);
    final ok = await controller.login(
      identifier: 'staff@smartinventory.local',
      password: 'pass',
    );

    expect(ok, isTrue);
    expect(
      container.read(authControllerProvider).status,
      AuthStatus.needsLocation,
    );

    await controller.selectLocation(_testLocation);
    final state = container.read(authControllerProvider);
    expect(state.status, AuthStatus.authenticated);
    expect(state.selectedLocation?.id, _testLocation.id);
  });

  test('login failure stores friendly error message', () async {
    when(
      () => mockRepo.login(
        identifier: 'staff@smartinventory.local',
        password: 'wrong',
      ),
    ).thenThrow(
      const ApiException(
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid',
        statusCode: 401,
      ),
    );

    final controller = container.read(authControllerProvider.notifier);
    final ok = await controller.login(
      identifier: 'staff@smartinventory.local',
      password: 'wrong',
    );

    expect(ok, isFalse);
    final state = container.read(authControllerProvider);
    expect(state.status, AuthStatus.unauthenticated);
    expect(state.errorMessage, 'Incorrect email/phone or password.');
  });

  test('checkSession preserves tokens on NETWORK_ERROR and clears only on auth failure',
      () async {
    when(() => mockStorage.getAccessToken()).thenAnswer((_) async => 'tok-1');
    when(() => mockStorage.clearAll()).thenAnswer((_) async {});
    when(() => mockRepo.getMe()).thenThrow(
      const ApiException(
        code: 'NETWORK_ERROR',
        message: 'Connection refused',
      ),
    );

    final controller = container.read(authControllerProvider.notifier);
    await controller.checkSession();

    verifyNever(() => mockStorage.clearAll());
    expect(
      container.read(authControllerProvider).status,
      AuthStatus.unauthenticated,
    );
    expect(
      container.read(authControllerProvider).errorMessage,
      contains('Cannot reach the server'),
    );

    when(() => mockRepo.getMe()).thenThrow(
      const ApiException(
        code: 'UNAUTHENTICATED',
        message: 'Expired',
        statusCode: 401,
      ),
    );
    await controller.checkSession();
    verify(() => mockStorage.clearAll()).called(1);
  });

  test('login with 2FA challenge holds token and completes on verifyTwoFactor',
      () async {
    when(
      () => mockRepo.login(
        identifier: 'admin@smartinventory.local',
        password: 'pass',
      ),
    ).thenThrow(const TwoFactorRequiredException('chal_mobile_1'));
    when(
      () => mockRepo.verifyTwoFactor(
        challengeToken: 'chal_mobile_1',
        code: '123456',
      ),
    ).thenAnswer((_) async => _testUser.copyWith(twoFactorEnabled: true));
    when(() => mockRepo.getLocations())
        .thenAnswer((_) async => [_testLocation]);

    final controller = container.read(authControllerProvider.notifier);
    final ok = await controller.login(
      identifier: 'admin@smartinventory.local',
      password: 'pass',
    );
    expect(ok, isFalse);
    expect(
      container.read(authControllerProvider).twoFactorChallengeToken,
      'chal_mobile_1',
    );

    final verified = await controller.verifyTwoFactor(code: '123456');
    expect(verified, isTrue);
    final state = container.read(authControllerProvider);
    expect(state.status, AuthStatus.needsLocation);
    expect(state.twoFactorChallengeToken, isNull);
    expect(state.user?.twoFactorEnabled, isTrue);
  });
}
