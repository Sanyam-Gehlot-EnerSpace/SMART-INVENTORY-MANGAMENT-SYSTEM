import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../tasks/domain/task_item.dart';
import 'home_controller.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userName = ref.watch(
      authControllerProvider.select((s) => s.user?.name),
    );
    final location = ref.watch(
      authControllerProvider.select((s) => s.selectedLocation),
    );
    final homeAsync = ref.watch(homeControllerProvider);
    final tokens = context.tokens;

    final firstName = (userName ?? 'Staff').split(' ').first;

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Hi, $firstName', style: AppText.h1),
            if (location != null)
              Row(
                children: [
                  Text(
                    location.name,
                    style: AppText.bodySm.copyWith(color: tokens.textSecondary),
                  ),
                  const SizedBox(width: AppSpace.sm),
                  BinChip(code: location.code),
                ],
              ),
          ],
        ),
        toolbarHeight: 72,
        actions: [
          IconButton(
            tooltip: 'Alerts',
            icon: const Icon(Icons.notifications_outlined),
            onPressed: () => context.push('/alerts'),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => ref.read(homeControllerProvider.notifier).refresh(),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpace.xl,
            AppSpace.sm,
            AppSpace.xl,
            116,
          ),
          children: [
            Text(
              'Quick Actions',
              style: AppText.h2.copyWith(color: tokens.textPrimary),
            ),
            const SizedBox(height: AppSpace.md),
            GridView.count(
              crossAxisCount: 2,
              crossAxisSpacing: AppSpace.md,
              mainAxisSpacing: AppSpace.md,
              childAspectRatio: 1.75,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                _QuickActionTile(
                  icon: Icons.south_west_rounded,
                  label: 'Receive',
                  tint: AppColors.healthyBg,
                  iconColor: AppColors.healthy,
                  onTap: () => context.push('/stock-in'),
                ),
                _QuickActionTile(
                  icon: Icons.north_east_rounded,
                  label: 'Issue',
                  tint: AppColors.brand100,
                  iconColor: AppColors.brand500,
                  onTap: () => context.push('/stock-out'),
                ),
                _QuickActionTile(
                  icon: Icons.swap_horiz_rounded,
                  label: 'Transfer',
                  tint: AppColors.warningBg,
                  iconColor: AppColors.warning,
                  onTap: () => context.push('/transfers'),
                ),
                _QuickActionTile(
                  icon: Icons.report_problem_outlined,
                  label: 'Report Issue',
                  tint: AppColors.criticalBg,
                  iconColor: AppColors.critical,
                  onTap: () => context.push('/requests/new'),
                ),
              ],
            ),
            const SizedBox(height: AppSpace.x2),
            homeAsync.when(
              loading: () => const AppSkeleton(count: 3, height: 84),
              error: (err, _) => AppErrorState(
                message: err is ApiException
                    ? err.friendlyMessage
                    : 'Unable to load dashboard.',
                onRetry: () =>
                    ref.read(homeControllerProvider.notifier).refresh(),
              ),
              data: (data) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'My Tasks',
                    style: AppText.h2.copyWith(color: tokens.textPrimary),
                  ),
                  const SizedBox(height: AppSpace.md),
                  if (data.tasks.isEmpty)
                    GlassCard(
                      child: Text(
                        'No assigned tasks right now.',
                        style: AppText.bodySm
                            .copyWith(color: tokens.textSecondary),
                      ),
                    )
                  else
                    ...data.tasks.map(
                      (task) => Padding(
                        padding: const EdgeInsets.only(bottom: AppSpace.md),
                        child: GlassCard(
                          padding: EdgeInsets.zero,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(AppRadius.card),
                            onTap: () {
                              if (task.type == TaskType.receiveTransfer) {
                                context.push('/transfers/${task.refId}/receive');
                              } else {
                                context.push('/requests/${task.refId}/edit');
                              }
                            },
                            child: Padding(
                              padding: const EdgeInsets.all(AppSpace.xl),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          task.title,
                                          style: AppText.body.copyWith(
                                            fontWeight: FontWeight.w600,
                                            color: tokens.textPrimary,
                                          ),
                                        ),
                                        const SizedBox(height: AppSpace.xs),
                                        Text(
                                          '${task.itemCount} items',
                                          style: AppText.bodySm.copyWith(
                                            color: tokens.textSecondary,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  StatusChip(
                                    label: task.priority.value,
                                    tone: task.priority == TaskPriority.high
                                        ? StatusTone.warning
                                        : StatusTone.info,
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  const SizedBox(height: AppSpace.lg),
                  Text(
                    'Alerts',
                    style: AppText.h2.copyWith(color: tokens.textPrimary),
                  ),
                  const SizedBox(height: AppSpace.md),
                  if (data.alerts.isEmpty)
                    GlassCard(
                      child: Text(
                        'No unread alerts.',
                        style: AppText.bodySm
                            .copyWith(color: tokens.textSecondary),
                      ),
                    )
                  else
                    ...data.alerts.take(3).map(
                          (alert) => Padding(
                            padding: const EdgeInsets.only(bottom: AppSpace.md),
                            child: GlassCard(
                              padding: EdgeInsets.zero,
                              child: InkWell(
                                borderRadius:
                                    BorderRadius.circular(AppRadius.card),
                                onTap: () => context.push('/alerts'),
                                child: Padding(
                                  padding: const EdgeInsets.all(AppSpace.xl),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        mainAxisAlignment:
                                            MainAxisAlignment.spaceBetween,
                                        children: [
                                          Expanded(
                                            child: Text(
                                              alert.title,
                                              style: AppText.body.copyWith(
                                                fontWeight: FontWeight.w600,
                                                color: tokens.textPrimary,
                                              ),
                                            ),
                                          ),
                                          StatusChip(
                                            label: alert.type,
                                            tone: StatusTone.warning,
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: AppSpace.xs),
                                      Text(
                                        alert.body,
                                        style: AppText.bodySm.copyWith(
                                          color: tokens.textSecondary,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                  const SizedBox(height: AppSpace.lg),
                  Text(
                    'My Requests',
                    style: AppText.h2.copyWith(color: tokens.textPrimary),
                  ),
                  const SizedBox(height: AppSpace.md),
                  if (data.requests.isEmpty)
                    GlassCard(
                      child: Text(
                        'No recent requests.',
                        style: AppText.bodySm
                            .copyWith(color: tokens.textSecondary),
                      ),
                    )
                  else
                    ...data.requests.map(
                      (req) => Padding(
                        padding: const EdgeInsets.only(bottom: AppSpace.md),
                        child: GlassCard(
                          padding: EdgeInsets.zero,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(AppRadius.card),
                            onTap: () => context.push('/requests'),
                            child: Padding(
                              padding: const EdgeInsets.all(AppSpace.xl),
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          req.type,
                                          style: AppText.body.copyWith(
                                            fontWeight: FontWeight.w600,
                                            color: tokens.textPrimary,
                                          ),
                                        ),
                                        if (req.note != null &&
                                            req.note!.isNotEmpty) ...[
                                          const SizedBox(height: AppSpace.xs),
                                          Text(
                                            req.note!,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: AppText.bodySm.copyWith(
                                              color: tokens.textSecondary,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                  StatusChip(
                                    label: req.status,
                                    tone: _requestTone(req.status),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  StatusTone _requestTone(String status) {
    return switch (status) {
      'APPROVED' => StatusTone.healthy,
      'REJECTED' => StatusTone.critical,
      'SENT_BACK' => StatusTone.warning,
      'PENDING' => StatusTone.info,
      _ => StatusTone.neutral,
    };
  }
}

class _QuickActionTile extends StatelessWidget {
  const _QuickActionTile({
    required this.icon,
    required this.label,
    required this.tint,
    required this.iconColor,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final Color tint;
  final Color iconColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return GlassCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.card),
        onTap: () {
          AppTheme.hapticTap();
          onTap();
        },
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: AppTheme.minTouchTarget),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpace.lg,
              vertical: AppSpace.md,
            ),
            child: Row(
              children: [
                CircleAvatar(
                  backgroundColor: tint,
                  child: Icon(icon, color: iconColor, size: 20),
                ),
                const SizedBox(width: AppSpace.md),
                Expanded(
                  child: Text(
                    label,
                    style: AppText.body.copyWith(
                      fontWeight: FontWeight.w600,
                      color: tokens.textPrimary,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
