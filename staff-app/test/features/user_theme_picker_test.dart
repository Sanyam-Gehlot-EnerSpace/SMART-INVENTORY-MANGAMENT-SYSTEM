import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:staff_app/core/models/location.dart';
import 'package:staff_app/core/network/api_exception.dart';
import 'package:staff_app/core/storage/app_database.dart';
import 'package:staff_app/core/storage/draft_repository.dart';
import 'package:staff_app/core/storage/token_storage.dart';
import 'package:staff_app/core/theme/app_theme.dart';
import 'package:staff_app/core/theme/app_theme_palette.dart';
import 'package:staff_app/features/auth/data/auth_repository.dart';
import 'package:staff_app/features/auth/domain/auth_state.dart';
import 'package:staff_app/features/auth/domain/user.dart';
import 'package:staff_app/features/auth/presentation/auth_controller.dart';
import 'package:staff_app/features/profile/presentation/profile_shell_screen.dart';
import 'package:staff_app/features/profile/presentation/settings_controller.dart';

class _MockAuthRepository extends Mock implements AuthRepository {}

class _MockTokenStorage extends Mock implements TokenStorage {}

const _loc1 = Location(
  id: 'loc-1',
  name: 'Main Warehouse',
  code: 'WH-MAIN',
  type: LocationType.warehouse,
  active: true,
  allowNegative: false,
);

const _baseUser = User(
  id: 'u1',
  name: 'Sanyam Gehlot',
  email: 'staff@smartinventory.local',
  role: Role.staff,
  status: UserStatus.active,
  mustChangePassword: false,
  theme: UserTheme.classic,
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
);

class _TestAuthController extends AuthController {
  @override
  AuthState build() => const AuthState(
        status: AuthStatus.authenticated,
        user: _baseUser,
        locations: [_loc1],
        selectedLocation: _loc1,
      );
}

class _FakeAdapter implements HttpClientAdapter {
  _FakeAdapter(this.handler);
  final Future<ResponseBody> Function(RequestOptions options) handler;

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

double _relativeLuminance(Color c) {
  double linearize(double channel) => channel <= 0.03928
      ? channel / 12.92
      : math.pow((channel + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * linearize(c.r) +
      0.7152 * linearize(c.g) +
      0.0722 * linearize(c.b);
}

double _contrastRatio(Color a, Color b) {
  final la = _relativeLuminance(a);
  final lb = _relativeLuminance(b);
  final brighter = math.max(la, lb);
  final darker = math.min(la, lb);
  return (brighter + 0.05) / (darker + 0.05);
}

void main() {
  setUpAll(() {
    registerFallbackValue(UserTheme.classic);
  });

  test('All 6 light and dark theme palettes meet >= 4.5:1 WCAG AA contrast',
      () {
    for (final theme in UserTheme.values) {
      for (final brightness in Brightness.values) {
        final spec = paletteSpecFor(theme, brightness);
        expect(
          _contrastRatio(spec.textPrimary, spec.cardRaised),
          greaterThanOrEqualTo(4.5),
          reason: '$theme $brightness textPrimary vs cardRaised',
        );
        expect(
          _contrastRatio(spec.textSecondary, spec.cardRaised),
          greaterThanOrEqualTo(4.5),
          reason: '$theme $brightness textSecondary vs cardRaised',
        );
        expect(
          _contrastRatio(spec.textTertiary, spec.card),
          greaterThanOrEqualTo(4.5),
          reason: '$theme $brightness textTertiary vs card',
        );
        expect(
          _contrastRatio(spec.brand, spec.cardRaised),
          greaterThanOrEqualTo(4.5),
          reason: '$theme $brightness brand vs cardRaised',
        );
        expect(
          _contrastRatio(spec.textOnBrand, spec.brand),
          greaterThanOrEqualTo(4.5),
          reason: '$theme $brightness textOnBrand vs brand',
        );
        expect(
          _contrastRatio(spec.brand, spec.brandTint),
          greaterThanOrEqualTo(4.5),
          reason: '$theme $brightness brand vs brandTint',
        );
      }
    }
  });

  test('User parses theme and RemoteAuthRepository sends PATCH /auth/me/preferences',
      () async {
    String? capturedMethod;
    String? capturedPath;
    Map<String, dynamic>? capturedBody;

    final dio = Dio(BaseOptions(baseUrl: 'http://mock'));
    dio.httpClientAdapter = _FakeAdapter((options) async {
      capturedMethod = options.method;
      capturedPath = options.path;
      capturedBody = options.data as Map<String, dynamic>?;
      return ResponseBody.fromString(
        jsonEncode({
          'data': {
            'id': 'u1',
            'name': 'Sanyam',
            'email': 'staff@smartinventory.local',
            'role': 'STAFF',
            'status': 'ACTIVE',
            'mustChangePassword': false,
            'theme': 'TEAL',
            'permissions': _baseUser.permissions.toJson(),
            'locationIds': ['loc-1'],
          },
        }),
        200,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );
    });

    final repo = RemoteAuthRepository(
      dio: dio,
      tokenStorage: _MockTokenStorage(),
    );
    final updated = await repo.updatePreferences(theme: UserTheme.teal);

    expect(capturedMethod, 'PATCH');
    expect(capturedPath, '/auth/me/preferences');
    expect(capturedBody, {'theme': 'TEAL'});
    expect(updated.theme, UserTheme.teal);
  });

  testWidgets(
      'ProfileShellScreen shows 6 themes, syncs selection to backend, and rolls back on failure',
      (tester) async {
    final mockAuth = _MockAuthRepository();
    when(() => mockAuth.updatePreferences(theme: UserTheme.lavender))
        .thenAnswer(
      (_) async => _baseUser.copyWith(theme: UserTheme.lavender),
    );
    when(() => mockAuth.updatePreferences(theme: UserTheme.sand)).thenThrow(
      const ApiException(
        statusCode: 500,
        code: 'SERVER_ERROR',
        message: 'Failed to persist theme',
      ),
    );

    late ProviderContainer container;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(mockAuth),
          tokenStorageProvider.overrideWithValue(_MockTokenStorage()),
          authControllerProvider.overrideWith(_TestAuthController.new),
        ],
        child: Builder(
          builder: (context) {
            container = ProviderScope.containerOf(context);
            return Consumer(
              builder: (_, ref, _) {
                final prefs = ref.watch(settingsControllerProvider);
                return MaterialApp(
                  theme: AppTheme.light(palette: prefs.palette),
                  darkTheme: AppTheme.dark(palette: prefs.palette),
                  themeMode: prefs.themeMode,
                  home: const ProfileShellScreen(),
                );
              },
            );
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('Sand'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();

    for (final label in ['Classic', 'Ocean', 'Teal', 'Lavender', 'Sand', 'Slate']) {
      expect(find.text(label), findsOneWidget);
    }

    await tester.tap(find.text('Lavender'));
    await tester.pumpAndSettle();

    verify(() => mockAuth.updatePreferences(theme: UserTheme.lavender))
        .called(1);
    expect(
      container.read(settingsControllerProvider).palette,
      UserTheme.lavender,
    );

    await tester.tap(find.text('Sand'));
    await tester.pumpAndSettle();

    expect(find.text('Failed to persist theme'), findsOneWidget);
    expect(
      container.read(settingsControllerProvider).palette,
      UserTheme.lavender,
    );
  });

  test('SettingsController persists ThemeMode, palette, glove mode, and haptics locally',
      () async {
    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);

    final firstContainer = ProviderContainer(
      overrides: [
        appDatabaseProvider.overrideWithValue(db),
        settingsDraftRepositoryProvider.overrideWith(
          (ref) => ref.watch(draftRepositoryProvider),
        ),
        authControllerProvider.overrideWith(_TestAuthController.new),
      ],
    );
    addTearDown(firstContainer.dispose);

    final notifier = firstContainer.read(settingsControllerProvider.notifier);
    notifier.setThemeMode(ThemeMode.dark);
    notifier.setPalette(UserTheme.teal);
    notifier.setGloveMode(true);
    notifier.setHapticsEnabled(false);

    // Allow async SQLite save to complete before simulating fresh launch.
    await Future<void>.delayed(const Duration(milliseconds: 50));

    final secondContainer = ProviderContainer(
      overrides: [
        appDatabaseProvider.overrideWithValue(db),
        settingsDraftRepositoryProvider.overrideWith(
          (ref) => ref.watch(draftRepositoryProvider),
        ),
        authControllerProvider.overrideWith(_TestAuthController.new),
      ],
    );
    addTearDown(() {
      AppTheme.hapticsEnabled = true;
      secondContainer.dispose();
    });

    await secondContainer
        .read(settingsControllerProvider.notifier)
        .loadLocalPreferences();
    final restored = secondContainer.read(settingsControllerProvider);
    expect(restored.themeMode, ThemeMode.dark);
    expect(restored.palette, UserTheme.teal);
    expect(restored.gloveMode, isTrue);
    expect(restored.hapticsEnabled, isFalse);
    expect(AppTheme.hapticsEnabled, isFalse);
  });
}
