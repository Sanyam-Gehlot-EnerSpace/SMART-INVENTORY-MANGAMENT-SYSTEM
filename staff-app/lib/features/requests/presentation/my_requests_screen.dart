import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../home/presentation/home_controller.dart';
import '../data/requests_repository.dart';

class MyRequestsScreen extends ConsumerStatefulWidget {
  const MyRequestsScreen({super.key});

  @override
  ConsumerState<MyRequestsScreen> createState() => _MyRequestsScreenState();
}

class _MyRequestsScreenState extends ConsumerState<MyRequestsScreen> {
  String? _statusFilter;
  String? _cancellingId;
  final Map<String, String> _cancelIdempotencyKeys = {};

  Future<void> _cancelRequest(String id) async {
    setState(() => _cancellingId = id);
    try {
      final key = _cancelIdempotencyKeys[id] ??=
          ref.read(dioClientProvider).newIdempotencyKey();
      await ref
          .read(requestsRepositoryProvider)
          .cancelRequest(id, idempotencyKey: key);
      _cancelIdempotencyKeys.remove(id);
      ref.invalidate(myRequestsProvider);
      ref.invalidate(homeControllerProvider);
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.friendlyMessage)),
        );
      }
    } finally {
      if (mounted) setState(() => _cancellingId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final asyncReqs = ref.watch(myRequestsProvider);
    final tokens = context.tokens;

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(
          title: const Text('My Requests'),
          actions: [
            IconButton(
              tooltip: 'New Request',
              icon: const Icon(Icons.add_rounded),
              onPressed: () => context.push('/requests/new'),
            ),
          ],
        ),
        body: Column(
          children: [
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: AppSpace.xl),
              child: Row(
                children: [null, 'PENDING', 'SENT_BACK', 'APPROVED', 'REJECTED']
                    .map((status) {
                  return Padding(
                    padding: const EdgeInsets.only(right: AppSpace.sm),
                    child: ChoiceChip(
                      label: Text(status ?? 'All'),
                      selected: _statusFilter == status,
                      onSelected: (_) {
                        AppTheme.hapticTap();
                        setState(() => _statusFilter = status);
                      },
                    ),
                  );
                }).toList(),
              ),
            ),
            const SizedBox(height: AppSpace.md),
            Expanded(
              child: RefreshIndicator(
                onRefresh: () async => ref.invalidate(myRequestsProvider),
                child: asyncReqs.when(
                  loading: () => ListView(
                    padding:
                        const EdgeInsets.symmetric(horizontal: AppSpace.xl),
                    children: const [AppSkeleton(count: 3, height: 96)],
                  ),
                  error: (err, _) => AppErrorState(
                    message: err is ApiException
                        ? err.friendlyMessage
                        : 'Unable to load requests.',
                    onRetry: () => ref.invalidate(myRequestsProvider),
                  ),
                  data: (all) {
                    final list = _statusFilter == null
                        ? all
                        : all.where((r) => r.status == _statusFilter).toList();
                    if (list.isEmpty) {
                      return ListView(
                        children: [
                          AppEmptyState(
                            icon: Icons.assignment_outlined,
                            title: 'No requests found',
                            subtitle: 'Submit a damage, adjustment, or new item request.',
                            actionLabel: 'New Request',
                            onAction: () => context.push('/requests/new'),
                          ),
                        ],
                      );
                    }

                    final notifier = ref.read(myRequestsProvider.notifier);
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
                        padding: const EdgeInsets.all(AppSpace.xl),
                        itemCount: list.length + (showLoader ? 1 : 0),
                        separatorBuilder: (_, _) =>
                            const SizedBox(height: AppSpace.md),
                        itemBuilder: (context, index) {
                          if (index >= list.length) {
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
                          final req = list[index];
                        final canEdit = req.status == 'SENT_BACK';
                        final canCancel = req.status == 'PENDING' ||
                            req.status == 'SENT_BACK';

                        return GlassCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    req.type,
                                    style: AppText.h2
                                        .copyWith(color: tokens.textPrimary),
                                  ),
                                  StatusChip(
                                    label: req.status,
                                    tone: switch (req.status) {
                                      'APPROVED' => StatusTone.healthy,
                                      'REJECTED' => StatusTone.critical,
                                      'SENT_BACK' => StatusTone.warning,
                                      'PENDING' => StatusTone.info,
                                      _ => StatusTone.neutral,
                                    },
                                  ),
                                ],
                              ),
                              if (req.note != null &&
                                  req.note!.isNotEmpty) ...[
                                const SizedBox(height: AppSpace.xs),
                                Text(
                                  req.note!,
                                  style: AppText.bodySm
                                      .copyWith(color: tokens.textSecondary),
                                ),
                              ],
                              if (req.decisionComment != null &&
                                  req.decisionComment!.isNotEmpty) ...[
                                const SizedBox(height: AppSpace.xs),
                                Text(
                                  'Reviewer: ${req.decisionComment!}',
                                  style: AppText.bodySm
                                      .copyWith(color: tokens.textPrimary),
                                ),
                              ],
                              if (canEdit || canCancel) ...[
                                const SizedBox(height: AppSpace.md),
                                Row(
                                  children: [
                                    if (canEdit)
                                      Expanded(
                                        child: PillButton(
                                          label: 'Resubmit',
                                          height: AppTheme.minTouchTarget,
                                          onPressed: () => context.push(
                                            '/requests/${req.id}/edit',
                                          ),
                                        ),
                                      ),
                                    if (canEdit && canCancel)
                                      const SizedBox(width: AppSpace.sm),
                                    if (canCancel)
                                      Expanded(
                                        child: PillButton(
                                          label: 'Cancel',
                                          variant: PillButtonVariant.danger,
                                          showArrow: false,
                                          isLoading: _cancellingId == req.id,
                                          height: AppTheme.minTouchTarget,
                                          onPressed: () =>
                                              _cancelRequest(req.id),
                                        ),
                                      ),
                                  ],
                                ),
                              ],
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
        ],
      ),
    ),
  );
  }
}
