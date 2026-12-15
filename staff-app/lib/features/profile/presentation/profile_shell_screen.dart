import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_theme_palette.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import 'settings_controller.dart';

class ProfileShellScreen extends ConsumerStatefulWidget {
  const ProfileShellScreen({super.key});

  @override
  ConsumerState<ProfileShellScreen> createState() => _ProfileShellScreenState();
}

class _ProfileShellScreenState extends ConsumerState<ProfileShellScreen> {
  bool _savingPalette = false;
  String? _themeError;

  Future<void> _selectPalette(UserTheme palette) async {
    if (_savingPalette) return;
    AppTheme.hapticTap();
    setState(() {
      _savingPalette = true;
      _themeError = null;
    });
    final error = await ref
        .read(settingsControllerProvider.notifier)
        .selectThemePalette(palette);
    if (!mounted) return;
    setState(() {
      _savingPalette = false;
      _themeError = error;
    });
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final prefs = ref.watch(settingsControllerProvider);
    final user = authState.user;
    final location = authState.selectedLocation;
    final tokens = context.tokens;
    final buttonHeight = prefs.gloveMode ? 64.0 : AppTheme.primaryActionHeight;

    return Scaffold(
      appBar: AppBar(title: const Text('Profile & Settings')),
      body: ListView(
        padding: AppTheme.pagePadding(context, withBottomNav: true),
        children: [
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        user?.name ?? 'Staff Member',
                        style: AppText.h2.copyWith(color: tokens.textPrimary),
                      ),
                    ),
                    if (user != null) ...[
                      const SizedBox(width: AppSpace.sm),
                      StatusChip(
                        label: user.role.value,
                        tone: StatusTone.info,
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: AppSpace.xs),
                Text(
                  user?.email ?? '',
                  style: AppText.bodySm.copyWith(color: tokens.textSecondary),
                ),
                const SizedBox(height: AppSpace.md),
                Wrap(
                  spacing: AppSpace.xs,
                  runSpacing: AppSpace.xs,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      'Location:',
                      style: AppText.bodySm.copyWith(
                        color: tokens.textSecondary,
                      ),
                    ),
                    if (location != null) ...[
                      Text(
                        location.name,
                        style: AppText.body.copyWith(
                          color: tokens.textPrimary,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                      BinChip(code: location.code),
                    ] else
                      Text(
                        'None',
                        style: AppText.body.copyWith(color: tokens.textPrimary),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpace.md),
          GlassCard(
            padding: EdgeInsets.zero,
            child: Material(
              type: MaterialType.transparency,
              child: Column(
                children: [
                  _NavTile(
                    icon: Icons.assignment_outlined,
                    title: 'My Requests',
                    minHeight: prefs.gloveMode ? 64 : AppTheme.minTouchTarget,
                    onTap: () => context.push('/requests'),
                  ),
                  const Divider(height: 1),
                  _NavTile(
                    icon: Icons.history_rounded,
                    title: 'My Activity',
                    minHeight: prefs.gloveMode ? 64 : AppTheme.minTouchTarget,
                    onTap: () => context.push('/activity'),
                  ),
                  const Divider(height: 1),
                  _NavTile(
                    icon: Icons.notifications_outlined,
                    title: 'Alerts',
                    minHeight: prefs.gloveMode ? 64 : AppTheme.minTouchTarget,
                    onTap: () => context.push('/alerts'),
                  ),
                  const Divider(height: 1),
                  _NavTile(
                    icon: Icons.swap_horiz_rounded,
                    title: 'Switch Location',
                    minHeight: prefs.gloveMode ? 64 : AppTheme.minTouchTarget,
                    onTap: () => context.push('/location-select'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpace.md),
          GlassCard(
            child: Material(
              type: MaterialType.transparency,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Preferences',
                    style: AppText.h2.copyWith(color: tokens.textPrimary),
                  ),
                  const SizedBox(height: AppSpace.md),
                  Text(
                    'Mode',
                    style: AppText.label.copyWith(color: tokens.textSecondary),
                  ),
                  const SizedBox(height: AppSpace.sm),
                  Wrap(
                    spacing: AppSpace.sm,
                    runSpacing: AppSpace.sm,
                    children: [
                      (ThemeMode.system, 'Auto'),
                      (ThemeMode.light, 'Light'),
                      (ThemeMode.dark, 'Dark'),
                    ].map((entry) {
                      return ChoiceChip(
                        label: Text(entry.$2),
                        selected: prefs.themeMode == entry.$1,
                        onSelected: (_) {
                          AppTheme.hapticTap();
                          ref
                              .read(settingsControllerProvider.notifier)
                              .setThemeMode(entry.$1);
                        },
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: AppSpace.sm),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Glove Mode'),
                    subtitle: const Text('Enlarges touch targets to 64 dp'),
                    value: prefs.gloveMode,
                    onChanged: (val) => ref
                        .read(settingsControllerProvider.notifier)
                        .setGloveMode(val),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Haptic Feedback'),
                    value: prefs.hapticsEnabled,
                    onChanged: (val) => ref
                        .read(settingsControllerProvider.notifier)
                        .setHapticsEnabled(val),
                  ),
                  const SizedBox(height: AppSpace.md),
                  Text(
                    'Color Theme',
                    style: AppText.label.copyWith(color: tokens.textSecondary),
                  ),
                  const SizedBox(height: AppSpace.sm),
                  if (_themeError != null) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: AppSpace.sm),
                      padding: const EdgeInsets.all(AppSpace.sm),
                      decoration: BoxDecoration(
                        color: AppColors.criticalBg,
                        borderRadius: BorderRadius.circular(AppRadius.inner),
                      ),
                      child: Text(
                        _themeError!,
                        style: AppText.bodySm.copyWith(
                          color: const Color(0xFFB51E4D),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                  Wrap(
                    spacing: AppSpace.sm,
                    runSpacing: AppSpace.sm,
                    children: UserTheme.values.map((option) {
                      final active = prefs.palette == option;
                      final spec = paletteSpecFor(
                        option,
                        Theme.of(context).brightness,
                      );
                      return Semantics(
                        button: true,
                        selected: active,
                        label: '${option.label} theme',
                        child: InkWell(
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                          onTap: _savingPalette
                              ? null
                              : () => _selectPalette(option),
                          child: Container(
                            constraints: const BoxConstraints(
                              minHeight: AppTheme.minTouchTarget,
                            ),
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpace.md,
                              vertical: AppSpace.xs,
                            ),
                            decoration: BoxDecoration(
                              color:
                                  active ? tokens.brandTint : tokens.cardRaised,
                              borderRadius:
                                  BorderRadius.circular(AppRadius.pill),
                              border: Border.all(
                                color:
                                    active ? tokens.brand : tokens.cardBorder,
                                width: active ? 1.5 : 1,
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 24,
                                  height: 24,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    gradient: spec.backdropGradient,
                                    border:
                                        Border.all(color: tokens.cardBorder),
                                  ),
                                  child: Center(
                                    child: Container(
                                      width: 10,
                                      height: 10,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: spec.brand,
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: AppSpace.sm),
                                Text(
                                  option.label,
                                  style: AppText.label.copyWith(
                                    color: tokens.textPrimary,
                                  ),
                                ),
                                if (active) ...[
                                  const SizedBox(width: AppSpace.xs),
                                  Icon(
                                    Icons.check_rounded,
                                    size: 16,
                                    color: tokens.brand,
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpace.lg),
          PillButton(
            label: 'Sign Out',
            icon: Icons.logout_rounded,
            height: buttonHeight,
            isLoading: authState.isLoading,
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
          ),
        ],
      ),
    );
  }
}

class _NavTile extends StatelessWidget {
  const _NavTile({
    required this.icon,
    required this.title,
    required this.minHeight,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final double minHeight;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return ListTile(
      minTileHeight: minHeight,
      leading: Icon(icon, color: tokens.brand),
      title: Text(
        title,
        style: AppText.body.copyWith(
          color: tokens.textPrimary,
          fontWeight: FontWeight.w500,
        ),
      ),
      trailing: Icon(Icons.chevron_right_rounded, color: tokens.textSecondary),
      onTap: () {
        AppTheme.hapticTap();
        onTap();
      },
    );
  }
}
