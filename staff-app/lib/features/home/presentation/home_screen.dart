import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../alerts/data/alerts_repository.dart';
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
    final unreadState = ref.watch(alertsUnreadControllerProvider);
    final homeUnread = homeAsync.value?.alerts.where((a) => !a.read).length ?? 0;
    final badgeCount = unreadState.unreadCount > homeUnread
        ? unreadState.unreadCount
        : homeUnread;
    final tokens = context.tokens;

    final firstName = (userName ?? 'Staff').split(' ').first;
    final textScale = MediaQuery.textScalerOf(context).scale(14) / 14;
    final useSingleColumnActions =
        MediaQuery.sizeOf(context).width < 360 && textScale > 1.35;

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Hi, $firstName',
              style: AppText.h1,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            if (location != null)
              Row(
                children: [
                  Flexible(
                    child: Text(
                      location.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppText.bodySm.copyWith(color: tokens.textSecondary),
                    ),
                  ),
                  const SizedBox(width: AppSpace.sm),
                  BinChip(code: location.code),
                ],
              ),
          ],
        ),
        toolbarHeight: 72 * textScale.clamp(1.0, 1.6),
        actions: [
          IconButton(
            tooltip: 'Alerts',
            icon: Badge.count(
              count: badgeCount,
              isLabelVisible: badgeCount > 0,
              child: const Icon(Icons.notifications_outlined),
            ),
            onPressed: () async {
              await context.push('/alerts');
              if (context.mounted) {
                unawaited(
                  ref.read(alertsUnreadControllerProvider.notifier).pollNow(),
                );
              }
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await Future.wait([
            ref.read(homeControllerProvider.notifier).refresh(),
            ref.read(alertsUnreadControllerProvider.notifier).pollNow(),
          ]);
        },
        child: ListView(
          padding: AppTheme.pagePadding(
            context,
            withBottomNav: true,
            top: AppSpace.sm,
          ),
          children: [
            Text(
              'Quick Actions',
              style: AppText.h2.copyWith(color: tokens.textPrimary),
            ),
            const SizedBox(height: AppSpace.md),
            _QuickActionsGrid(
              singleColumn: useSingleColumnActions,
              tiles: [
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
                  tint: tokens.brandTint,
                  iconColor: tokens.brand,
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
                                  const SizedBox(width: AppSpace.sm),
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
                                          const SizedBox(width: AppSpace.sm),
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
                                  const SizedBox(width: AppSpace.sm),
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

class _QuickActionsGrid extends StatelessWidget {
  const _QuickActionsGrid({
    required this.tiles,
    required this.singleColumn,
  });

  final List<Widget> tiles;
  final bool singleColumn;

  @override
  Widget build(BuildContext context) {
    if (singleColumn) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < tiles.length; i++) ...[
            if (i > 0) const SizedBox(height: AppSpace.md),
            tiles[i],
          ],
        ],
      );
    }

    return Column(
      children: [
        for (var i = 0; i < tiles.length; i += 2) ...[
          if (i > 0) const SizedBox(height: AppSpace.md),
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(child: tiles[i]),
                const SizedBox(width: AppSpace.md),
                Expanded(
                  child: i + 1 < tiles.length
                      ? tiles[i + 1]
                      : const SizedBox.shrink(),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

class _QuickActionTile extends StatefulWidget {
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
  State<_QuickActionTile> createState() => _QuickActionTileState();
}

class _QuickActionTileState extends State<_QuickActionTile> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return AnimatedScale(
      scale: _pressed ? 0.97 : 1.0,
      duration: AppTheme.motionDuration(context, AppTheme.motionFast),
      curve: AppTheme.softEase,
      child: GlassCard(
        padding: EdgeInsets.zero,
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.card),
          onHighlightChanged: (v) {
            if (_pressed != v) setState(() => _pressed = v);
          },
          onTap: () {
            AppTheme.hapticTap();
            widget.onTap();
          },
          child: ConstrainedBox(
            constraints: const BoxConstraints(
              minHeight: AppTheme.minTouchTarget + 16,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpace.lg,
                vertical: AppSpace.md,
              ),
              child: Row(
                children: [
                  CircleAvatar(
                    backgroundColor: widget.tint,
                    child: Icon(widget.icon, color: widget.iconColor, size: 20),
                  ),
                  const SizedBox(width: AppSpace.md),
                  Expanded(
                    child: Text(
                      widget.label,
                      style: AppText.body.copyWith(
                        fontWeight: FontWeight.w600,
                        color: tokens.textPrimary,
                      ),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
