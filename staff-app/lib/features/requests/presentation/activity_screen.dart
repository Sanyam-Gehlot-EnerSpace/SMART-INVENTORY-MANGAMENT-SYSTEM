import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../data/requests_repository.dart';

class ActivityScreen extends ConsumerWidget {
  const ActivityScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncMoves = ref.watch(myActivityProvider);
    final tokens = context.tokens;
    final fmt = DateFormat.MMMd().add_jm();

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(title: const Text('My Activity')),
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(myActivityProvider),
          child: asyncMoves.when(
            loading: () => ListView(
              padding: AppTheme.pagePadding(context),
              children: const [AppSkeleton(count: 4, height: 72)],
            ),
            error: (err, _) => AppErrorState(
              message: err is ApiException
                  ? err.friendlyMessage
                  : 'Unable to load activity.',
              onRetry: () => ref.invalidate(myActivityProvider),
            ),
            data: (moves) {
              if (moves.isEmpty) {
                return ListView(
                  padding: AppTheme.pagePadding(context),
                  children: const [
                    AppEmptyState(
                      icon: Icons.history_rounded,
                      title: 'No activity yet',
                      subtitle: 'Your posted stock movements appear here.',
                    ),
                  ],
                );
              }

              final notifier = ref.read(myActivityProvider.notifier);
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
                  padding: AppTheme.pagePadding(context),
                  itemCount: moves.length + (showLoader ? 1 : 0),
                  separatorBuilder: (_, _) =>
                      const SizedBox(height: AppSpace.md),
                  itemBuilder: (context, index) {
                    if (index >= moves.length) {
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
                    final m = moves[index];
                    final qtyText =
                        '${m.qty > 0 ? '+' : ''}${m.qty == m.qty.toInt() ? m.qty.toInt() : m.qty}';
                    return GlassCard(
                      padding: const EdgeInsets.all(AppSpace.lg),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  m.itemName,
                                  style: AppText.body.copyWith(
                                    fontWeight: FontWeight.w600,
                                    color: tokens.textPrimary,
                                  ),
                                ),
                                const SizedBox(height: AppSpace.xs),
                                Text(
                                  '${m.type} · ${fmt.format(m.createdAt.toLocal())}',
                                  style: AppText.bodySm.copyWith(
                                    color: tokens.textSecondary,
                                  ),
                                ),
                                if (m.note != null && m.note!.isNotEmpty) ...[
                                  const SizedBox(height: AppSpace.xs),
                                  Text(
                                    m.note!,
                                    style: AppText.bodySm.copyWith(
                                      color: tokens.textTertiary,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
<<<<<<< HEAD
                          Text(
                            qtyText,
                            style: AppText.mono.copyWith(
                              color: m.qty >= 0
                                  ? AppColors.healthy
                                  : AppColors.critical,
                            ),
=======
                        ),
                        const SizedBox(width: AppSpace.sm),
                        Text(
                          qtyText,
                          style: AppText.mono.copyWith(
                            color: m.qty >= 0
                                ? AppColors.healthy
                                : AppColors.critical,
>>>>>>> ui/design-polish
                          ),
                        ],
                      ),
                    );
                  },
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
