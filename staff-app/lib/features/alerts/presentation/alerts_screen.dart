import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../home/presentation/home_controller.dart';
import '../data/alerts_repository.dart';

class AlertsScreen extends ConsumerWidget {
  const AlertsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unreadOnly = ref.watch(alertsUnreadOnlyProvider);
    final alertsAsync = ref.watch(alertsListProvider);
    final tokens = context.tokens;
    final fmt = DateFormat.MMMd().add_jm();

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(title: const Text('Alerts')),
        body: Column(
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: EdgeInsets.symmetric(
                  horizontal: AppTheme.horizontalPadding(context),
                ),
                child: Row(
                  children: [
                    ChoiceChip(
                      label: const Text('All'),
                      selected: !unreadOnly,
                      onSelected: (_) {
                        AppTheme.hapticTap();
                        ref
                            .read(alertsUnreadOnlyProvider.notifier)
                            .setUnreadOnly(false);
                      },
                    ),
                    const SizedBox(width: AppSpace.sm),
                    ChoiceChip(
                      label: const Text('Unread'),
                      selected: unreadOnly,
                      onSelected: (_) {
                        AppTheme.hapticTap();
                        ref
                            .read(alertsUnreadOnlyProvider.notifier)
                            .setUnreadOnly(true);
                      },
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpace.md),
            Expanded(
              child: RefreshIndicator(
                onRefresh: () async => ref.invalidate(alertsListProvider),
                child: alertsAsync.when(
                  loading: () => ListView(
                    padding: AppTheme.pagePadding(context, top: 0),
                    children: const [AppSkeleton(count: 3, height: 84)],
                  ),
                  error: (err, _) => AppErrorState(
                    message: err is ApiException
                        ? err.friendlyMessage
                        : 'Unable to load alerts.',
                    onRetry: () => ref.invalidate(alertsListProvider),
                  ),
                  data: (alerts) {
                    if (alerts.isEmpty) {
                      return ListView(
                        padding: AppTheme.pagePadding(context),
                        children: const [
                          AppEmptyState(
                            icon: Icons.notifications_none_rounded,
                            title: 'No alerts',
                            subtitle: 'You are all caught up.',
                          ),
                        ],
                      );
                    }

                    final notifier = ref.read(alertsListProvider.notifier);
                    final showLoader = notifier.hasMore;
                    return NotificationListener<ScrollNotification>(
                      onNotification: (notification) {
                        if (notification.metrics.pixels >=
                            notification.metrics.maxScrollExtent - 200) {
                          notifier.loadMore();
                        }
                        return false;
                      },
                      child: ListView.separated(
                        padding: AppTheme.pagePadding(context, top: 0),
                        itemCount: alerts.length + (showLoader ? 1 : 0),
                        separatorBuilder: (_, _) =>
                            const SizedBox(height: AppSpace.md),
                        itemBuilder: (context, index) {
                          if (index >= alerts.length) {
                            return const Padding(
                              padding: EdgeInsets.symmetric(vertical: AppSpace.md),
                              child: Center(
                                child: SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                ),
                              ),
                            );
                          }
                          final alert = alerts[index];
                        return GlassCard(
                          padding: EdgeInsets.zero,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(AppRadius.card),
                            onTap: () async {
                              if (!alert.read) {
                                try {
                                  await ref
                                      .read(
                                        alertsUnreadControllerProvider.notifier,
                                      )
                                      .markRead(alert.id);
                                  ref.invalidate(alertsListProvider);
                                  ref.invalidate(homeControllerProvider);
                                } on ApiException catch (e) {
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(content: Text(e.friendlyMessage)),
                                    );
                                  }
                                }
                              }
                            },
                            child: Padding(
                              padding: const EdgeInsets.all(AppSpace.lg),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment:
                                        MainAxisAlignment.spaceBetween,
                                    children: [
                                      Expanded(
                                        child: Text(
                                          alert.title,
                                          style: AppText.body.copyWith(
                                            fontWeight: alert.read
                                                ? FontWeight.w500
                                                : FontWeight.w700,
                                            color: tokens.textPrimary,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: AppSpace.sm),
                                      StatusChip(
                                        label: alert.read ? 'Read' : 'New',
                                        tone: alert.read
                                            ? StatusTone.neutral
                                            : StatusTone.warning,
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
                                  const SizedBox(height: AppSpace.xs),
                                  Text(
                                    fmt.format(alert.createdAt.toLocal()),
                                    style: AppText.bodySm.copyWith(
                                      color: tokens.textTertiary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  );
                  },
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
