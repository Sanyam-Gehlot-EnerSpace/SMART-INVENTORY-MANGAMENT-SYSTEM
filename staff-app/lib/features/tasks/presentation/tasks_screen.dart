import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../home/presentation/home_controller.dart';
import '../domain/task_item.dart';

class TasksScreen extends ConsumerStatefulWidget {
  const TasksScreen({super.key});

  @override
  ConsumerState<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends ConsumerState<TasksScreen> {
  TaskType? _filter;

  @override
  Widget build(BuildContext context) {
    final homeAsync = ref.watch(homeControllerProvider);
    final tokens = context.tokens;

    return Scaffold(
      appBar: AppBar(title: const Text('Tasks')),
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
                    selected: _filter == null,
                    onSelected: (_) {
                      AppTheme.hapticTap();
                      setState(() => _filter = null);
                    },
                  ),
                  const SizedBox(width: AppSpace.sm),
                  ChoiceChip(
                    label: const Text('Transfers'),
                    selected: _filter == TaskType.receiveTransfer,
                    onSelected: (_) {
                      AppTheme.hapticTap();
                      setState(() => _filter = TaskType.receiveTransfer);
                    },
                  ),
                  const SizedBox(width: AppSpace.sm),
                  ChoiceChip(
                    label: const Text('Requests'),
                    selected: _filter == TaskType.fixRequest,
                    onSelected: (_) {
                      AppTheme.hapticTap();
                      setState(() => _filter = TaskType.fixRequest);
                    },
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: AppSpace.md),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () =>
                  ref.read(homeControllerProvider.notifier).refresh(),
              child: homeAsync.when(
                loading: () => ListView(
                  padding: AppTheme.pagePadding(context, top: 0),
                  children: const [AppSkeleton(count: 3, height: 84)],
                ),
                error: (err, _) => AppErrorState(
                  message: err is ApiException
                      ? err.friendlyMessage
                      : 'Unable to load tasks.',
                  onRetry: () =>
                      ref.read(homeControllerProvider.notifier).refresh(),
                ),
                data: (data) {
                  final tasks = _filter == null
                      ? data.tasks
                      : data.tasks.where((t) => t.type == _filter).toList();
                  if (tasks.isEmpty) {
                    return ListView(
                      padding: AppTheme.pagePadding(context, withBottomNav: true),
                      children: const [
                        AppEmptyState(
                          icon: Icons.task_alt_rounded,
                          title: 'All clear',
                          subtitle: 'No pending tasks assigned right now.',
                        ),
                      ],
                    );
                  }

                  return ListView.separated(
                    padding: AppTheme.pagePadding(
                      context,
                      withBottomNav: true,
                      top: 0,
                    ),
                    itemCount: tasks.length,
                    separatorBuilder: (_, _) =>
                        const SizedBox(height: AppSpace.md),
                    itemBuilder: (context, index) {
                      final task = tasks[index];
                      return GlassCard(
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
                                        '${task.itemCount} items · ${task.type.value}',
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
                      );
                    },
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }
}
