import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';

class ProfileShellScreen extends ConsumerWidget {
  const ProfileShellScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authControllerProvider);
    final user = authState.user;
    final location = authState.selectedLocation;
    final tokens = context.tokens;

    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(
          AppSpace.xl,
          AppSpace.md,
          AppSpace.xl,
          112,
        ),
        children: [
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  user?.name ?? 'Staff Member',
                  style: AppText.h2.copyWith(color: tokens.textPrimary),
                ),
                const SizedBox(height: AppSpace.xs),
                Text(
                  user?.email ?? '',
                  style: AppText.bodySm.copyWith(color: tokens.textSecondary),
                ),
                const SizedBox(height: AppSpace.md),
                Row(
                  children: [
                    Text(
                      'Active location: ',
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
                      const SizedBox(width: AppSpace.sm),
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
          const SizedBox(height: AppSpace.lg),
          PillButton(
            label: 'Switch Location',
            icon: Icons.swap_horiz_rounded,
            variant: PillButtonVariant.secondary,
            showArrow: false,
            onPressed: () => context.go('/location-select'),
          ),
          const SizedBox(height: AppSpace.md),
          PillButton(
            label: 'Sign Out',
            icon: Icons.logout_rounded,
            isLoading: authState.isLoading,
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
          ),
        ],
      ),
    );
  }
}
