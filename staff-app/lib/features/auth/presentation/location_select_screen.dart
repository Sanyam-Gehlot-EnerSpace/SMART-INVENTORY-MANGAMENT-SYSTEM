import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import 'auth_controller.dart';

class LocationSelectScreen extends ConsumerWidget {
  const LocationSelectScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final authState = ref.watch(authControllerProvider);
    final locations = authState.locations.where((l) => l.active).toList();
    final tokens = context.tokens;

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Select Location'),
          actions: [
            IconButton(
              onPressed: authState.isLoading
                  ? null
                  : () => ref.read(authControllerProvider.notifier).logout(),
              icon: const Icon(Icons.logout_rounded),
              tooltip: 'Sign Out',
            ),
          ],
        ),
        body: SafeArea(
          child: Builder(
            builder: (context) {
              if (authState.isLoading && locations.isEmpty) {
                return Padding(
                  padding: AppTheme.pagePadding(context),
                  child: const AppSkeleton(),
                );
              }
              if (authState.errorMessage != null && locations.isEmpty) {
                return Padding(
                  padding: AppTheme.pagePadding(context),
                  child: AppErrorState(
                    message: authState.errorMessage!,
                    onRetry: () => ref
                        .read(authControllerProvider.notifier)
                        .refreshLocations(),
                  ),
                );
              }
              if (locations.isEmpty) {
                return Padding(
                  padding: AppTheme.pagePadding(context),
                  child: AppEmptyState(
                    icon: Icons.location_off_outlined,
                    title: 'No assigned locations',
                    subtitle:
                        'Ask your administrator to assign a warehouse or store.',
                    actionLabel: 'Refresh',
                    onAction: () => ref
                        .read(authControllerProvider.notifier)
                        .refreshLocations(),
                  ),
                );
              }

              return ListView.separated(
                padding: AppTheme.pagePadding(context),
                itemCount: locations.length,
                separatorBuilder: (_, _) => const SizedBox(height: AppSpace.md),
                itemBuilder: (context, index) {
                    final loc = locations[index];
                    final selected = authState.selectedLocation?.id == loc.id;
                    return GlassCard(
                      padding: EdgeInsets.zero,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(AppRadius.card),
                        onTap: () async {
                          AppTheme.hapticTap();
                          await ref
                              .read(authControllerProvider.notifier)
                              .selectLocation(loc);
                          if (!context.mounted) return;
                          if (Navigator.of(context).canPop()) {
                            Navigator.of(context).pop();
                          } else {
                            context.go('/home');
                          }
                        },
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(
                            minHeight: AppTheme.minTouchTarget + 16,
                          ),
                          child: Padding(
                            padding: const EdgeInsets.all(AppSpace.xl),
                            child: Row(
                              children: [
                                CircleAvatar(
                                  backgroundColor: AppColors.brand100,
                                  child: const Icon(
                                    Icons.warehouse_outlined,
                                    color: AppColors.brand500,
                                  ),
                                ),
                                const SizedBox(width: AppSpace.lg),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        loc.name,
                                        style: AppText.h2.copyWith(
                                          color: tokens.textPrimary,
                                        ),
                                      ),
                                      const SizedBox(height: AppSpace.xs),
                                      Wrap(
                                        spacing: AppSpace.sm,
                                        runSpacing: AppSpace.xs,
                                        crossAxisAlignment:
                                            WrapCrossAlignment.center,
                                        children: [
                                          BinChip(code: loc.code),
                                          Text(
                                            loc.type.value,
                                            style: AppText.bodySm.copyWith(
                                              color: tokens.textSecondary,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: AppSpace.sm),
                                Icon(
                                  selected
                                      ? Icons.check_circle_rounded
                                      : Icons.chevron_right_rounded,
                                  color: selected
                                      ? tokens.brand
                                      : tokens.textSecondary,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                );
            },
          ),
        ),
      ),
    );
  }
}
