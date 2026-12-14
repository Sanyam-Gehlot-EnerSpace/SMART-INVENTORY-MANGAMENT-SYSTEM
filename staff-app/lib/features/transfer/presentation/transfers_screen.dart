import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/domain/user.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/transfer_repository.dart';
import '../domain/transfer.dart';

class TransfersScreen extends ConsumerWidget {
  const TransfersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final transfersAsync = ref.watch(transfersListProvider);
    final direction = ref.watch(transferDirectionProvider);
    final user = ref.watch(authControllerProvider).user;
    final canCreate = user?.role == Role.admin ||
        (user?.permissions.createTransfers ?? false);
    final tokens = context.tokens;
    final textScale = MediaQuery.textScalerOf(context).scale(14) / 14;
    final stackActions =
        MediaQuery.sizeOf(context).width < 360 || textScale > 1.4;

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(title: const Text('Transfers & Moves')),
        body: RefreshIndicator(
          onRefresh: () async => ref.invalidate(transfersListProvider),
          child: ListView(
            padding: AppTheme.pagePadding(context),
            children: [
              if (stackActions || !canCreate)
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    PillButton(
                      label: 'Bin Move',
                      variant: PillButtonVariant.secondary,
                      showArrow: false,
                      height: AppTheme.minTouchTarget,
                      onPressed: () => context.push('/bin-move'),
                    ),
                    if (canCreate) ...[
                      const SizedBox(height: AppSpace.sm),
                      PillButton(
                        label: 'Send Transfer',
                        height: AppTheme.minTouchTarget,
                        onPressed: () => context.push('/transfers/new'),
                      ),
                    ],
                  ],
                )
              else
                Row(
                  children: [
                    Expanded(
                      child: PillButton(
                        label: 'Bin Move',
                        variant: PillButtonVariant.secondary,
                        showArrow: false,
                        height: AppTheme.minTouchTarget,
                        onPressed: () => context.push('/bin-move'),
                      ),
                    ),
                    const SizedBox(width: AppSpace.sm),
                    Expanded(
                      child: PillButton(
                        label: 'Send Transfer',
                        height: AppTheme.minTouchTarget,
                        onPressed: () => context.push('/transfers/new'),
                      ),
                    ),
                  ],
                ),
              const SizedBox(height: AppSpace.md),
              Wrap(
                spacing: AppSpace.sm,
                runSpacing: AppSpace.sm,
                children: [
                  ChoiceChip(
                    label: const Text('All'),
                    selected: direction == null,
                    onSelected: (_) {
                      AppTheme.hapticTap();
                      ref
                          .read(transferDirectionProvider.notifier)
                          .setDirection(null);
                    },
                  ),
                  ChoiceChip(
                    label: const Text('Incoming'),
                    selected: direction == 'in',
                    onSelected: (_) {
                      AppTheme.hapticTap();
                      ref
                          .read(transferDirectionProvider.notifier)
                          .setDirection('in');
                    },
                  ),
                  ChoiceChip(
                    label: const Text('Outgoing'),
                    selected: direction == 'out',
                    onSelected: (_) {
                      AppTheme.hapticTap();
                      ref
                          .read(transferDirectionProvider.notifier)
                          .setDirection('out');
                    },
                  ),
                ],
              ),
              const SizedBox(height: AppSpace.lg),
              transfersAsync.when(
                loading: () => const AppSkeleton(count: 3, height: 84),
                error: (err, _) => AppErrorState(
                  message: err is ApiException
                      ? err.friendlyMessage
                      : 'Unable to load transfers.',
                  onRetry: () => ref.invalidate(transfersListProvider),
                ),
                data: (transfers) {
                  if (transfers.isEmpty) {
                    return const AppEmptyState(
                      icon: Icons.swap_horiz_rounded,
                      title: 'No transfers yet',
                      subtitle: 'Incoming and outgoing transfers appear here.',
                    );
                  }
                  return Column(
                    children: transfers
                        .map(
                          (t) => Padding(
                            padding: const EdgeInsets.only(bottom: AppSpace.md),
                            child: GlassCard(
                              padding: EdgeInsets.zero,
                              child: InkWell(
                                borderRadius:
                                    BorderRadius.circular(AppRadius.card),
                                onTap: t.status == TransferStatus.inTransit
                                    ? () => context.push(
                                          '/transfers/${t.id}/receive',
                                        )
                                    : null,
                                child: Padding(
                                  padding: const EdgeInsets.all(AppSpace.lg),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            BinChip(code: t.number),
                                            const SizedBox(height: AppSpace.xs),
                                            Text(
                                              '${t.lines.length} lines · ${t.createdByName}',
                                              style: AppText.bodySm.copyWith(
                                                color: tokens.textSecondary,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      const SizedBox(width: AppSpace.sm),
                                      StatusChip(
                                        label: t.status.value,
                                        tone: _tone(t.status),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        )
                        .toList(),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  StatusTone _tone(TransferStatus status) {
    return switch (status) {
      TransferStatus.received => StatusTone.healthy,
      TransferStatus.inTransit => StatusTone.info,
      TransferStatus.mismatch => StatusTone.warning,
      TransferStatus.rejected => StatusTone.critical,
      _ => StatusTone.neutral,
    };
  }
}
