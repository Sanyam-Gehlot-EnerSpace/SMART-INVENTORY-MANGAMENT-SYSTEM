import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/network/api_config.dart';
import 'core/router/app_router.dart';
import 'core/storage/draft_repository.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/presentation/auth_controller.dart';
import 'features/profile/presentation/settings_controller.dart';

void main() {
  ApiConfig.assertValidForBuild();
  runApp(
    ProviderScope(
      overrides: [
        settingsDraftRepositoryProvider.overrideWith(
          (ref) => ref.watch(draftRepositoryProvider),
        ),
      ],
      child: const StaffApp(),
    ),
  );
}

class StaffApp extends ConsumerStatefulWidget {
  const StaffApp({super.key, this.checkSessionOnStart = true});

  final bool checkSessionOnStart;

  @override
  ConsumerState<StaffApp> createState() => _StaffAppState();
}

class _StaffAppState extends ConsumerState<StaffApp> {
  @override
  void initState() {
    super.initState();
    if (widget.checkSessionOnStart) {
      Future.microtask(
        () => ref.read(authControllerProvider.notifier).checkSession(),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(routerProvider);
    final prefs = ref.watch(settingsControllerProvider);
    return MaterialApp.router(
      title: 'Smart Inventory Staff',
      theme: AppTheme.light(palette: prefs.palette),
      darkTheme: AppTheme.dark(palette: prefs.palette),
      themeMode: prefs.themeMode,
      routerConfig: router,
    );
  }
}
