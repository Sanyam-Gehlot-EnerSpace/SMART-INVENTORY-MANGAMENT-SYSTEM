import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_config.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/stock_level.dart';
import 'inventory_controller.dart';
import 'item_sheet.dart';

class InventoryScreen extends ConsumerStatefulWidget {
  const InventoryScreen({super.key});

  @override
  ConsumerState<InventoryScreen> createState() => _InventoryScreenState();
}

class _InventoryScreenState extends ConsumerState<InventoryScreen> {
  final _searchController = TextEditingController();
  Timer? _searchDebounce;
  bool _openingSheet = false;

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchChanged(String val) {
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 280), () {
      if (mounted) {
        ref.read(inventoryQueryProvider.notifier).setQuery(val);
      }
    });
  }

  Future<void> _openItem(StockLevel level) async {
    if (_openingSheet) return;
    setState(() => _openingSheet = true);
    try {
      final lookup = await ref
          .read(itemsRepositoryProvider)
          .lookupByCode(level.sku);
      if (!mounted) return;
      await showItemDetailSheet(context, lookup: lookup);
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.friendlyMessage)),
      );
    } finally {
      if (mounted) {
        setState(() => _openingSheet = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final stockAsync = ref.watch(inventoryStockProvider);
    final queryState = ref.watch(inventoryQueryProvider);
    final categories = ref.watch(categoriesProvider).value ?? const [];
    final tokens = context.tokens;

    final hPad = AppTheme.horizontalPadding(context);
    final textScale = MediaQuery.textScalerOf(context).scale(14) / 14;
    final stackItemMeta =
        MediaQuery.sizeOf(context).width < 360 && textScale > 1.4;

    return Scaffold(
      appBar: AppBar(title: const Text('Inventory')),
      body: Column(
        children: [
          Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  textInputAction: TextInputAction.search,
                  onChanged: _onSearchChanged,
                  onSubmitted: (val) {
                    _searchDebounce?.cancel();
                    ref.read(inventoryQueryProvider.notifier).setQuery(val);
                  },
                  decoration: InputDecoration(
                    hintText: 'Search item or SKU',
                    prefixIcon: const Icon(Icons.search_rounded),
                    suffixIcon: IconButton(
                      tooltip: 'Scan barcode',
                      icon: const Icon(Icons.qr_code_scanner_rounded),
                      onPressed: () {
                        AppTheme.hapticTap();
                        context.go('/scan');
                      },
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(AppRadius.pill),
                      borderSide: BorderSide(color: tokens.cardBorder),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(AppRadius.pill),
                      borderSide: BorderSide(color: tokens.cardBorder),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpace.md),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _HealthFilterChip(
                        label: 'All',
                        selected: queryState.health == null,
                        onTap: () => ref
                            .read(inventoryQueryProvider.notifier)
                            .setHealth(null),
                      ),
                      const SizedBox(width: AppSpace.sm),
                      _HealthFilterChip(
                        label: 'Healthy',
                        selected: queryState.health == StockHealth.healthy,
                        onTap: () => ref
                            .read(inventoryQueryProvider.notifier)
                            .setHealth(StockHealth.healthy),
                      ),
                      const SizedBox(width: AppSpace.sm),
                      _HealthFilterChip(
                        label: 'Low',
                        selected: queryState.health == StockHealth.low,
                        onTap: () => ref
                            .read(inventoryQueryProvider.notifier)
                            .setHealth(StockHealth.low),
                      ),
                      const SizedBox(width: AppSpace.sm),
                      _HealthFilterChip(
                        label: 'Out',
                        selected: queryState.health == StockHealth.out,
                        onTap: () => ref
                            .read(inventoryQueryProvider.notifier)
                            .setHealth(StockHealth.out),
                      ),
                      if (categories.isNotEmpty) ...[
                        const SizedBox(width: AppSpace.sm),
                        Container(
                          width: 1,
                          height: 22,
                          color: tokens.cardBorder,
                        ),
                        ...categories.map(
                          (cat) => Padding(
                            padding: const EdgeInsets.only(left: AppSpace.sm),
                            child: _HealthFilterChip(
                              label: cat.name,
                              selected: queryState.categoryId == cat.id,
                              onTap: () => ref
                                  .read(inventoryQueryProvider.notifier)
                                  .setCategory(
                                    queryState.categoryId == cat.id
                                        ? null
                                        : cat.id,
                                  ),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpace.md),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () =>
                  ref.read(inventoryStockProvider.notifier).refresh(),
              child: stockAsync.when(
                loading: () => ListView(
                  padding: AppTheme.pagePadding(context, top: 0),
                  children: const [AppSkeleton(count: 4, height: 84)],
                ),
                error: (err, _) => AppErrorState(
                  message: err is ApiException
                      ? err.friendlyMessage
                      : 'Unable to load inventory.',
                  onRetry: () =>
                      ref.read(inventoryStockProvider.notifier).refresh(),
                ),
                data: (levels) {
                  if (levels.isEmpty) {
                    return ListView(
                      padding: AppTheme.pagePadding(context, withBottomNav: true),
                      children: [
                        AppEmptyState(
                          icon: Icons.inventory_2_outlined,
                          title: 'No matching items',
                          subtitle:
                              'Try clearing filters or scanning a barcode.',
                          actionLabel: 'Reset filters',
                          onAction: () {
                            _searchController.clear();
                            ref.read(inventoryQueryProvider.notifier).reset();
                          },
                        ),
                      ],
                    );
                  }

                  final notifier = ref.read(inventoryStockProvider.notifier);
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
                      padding: AppTheme.pagePadding(
                        context,
                        withBottomNav: true,
                        top: 0,
                      ),
                      itemCount: levels.length + (showLoader ? 1 : 0),
                      separatorBuilder: (_, _) =>
                          const SizedBox(height: AppSpace.md),
                      itemBuilder: (context, index) {
                        if (index >= levels.length) {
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
                        final item = levels[index];
                      final color = switch (item.health) {
                        StockHealth.healthy => AppColors.healthy,
                        StockHealth.low => AppColors.warning,
                        StockHealth.out => AppColors.critical,
                      };
                      final ratio = item.reorderLevel != null &&
                              item.reorderLevel! > 0
                          ? item.available / (item.reorderLevel! * 2)
                          : null;

                      return GlassCard(
                        padding: EdgeInsets.zero,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(AppRadius.card),
                          onTap: () => _openItem(item),
                          child: Padding(
                            padding: const EdgeInsets.all(AppSpace.lg),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    _ItemThumb(imageUrl: item.imageUrl),
                                    const SizedBox(width: AppSpace.md),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            item.itemName,
                                            style: AppText.body.copyWith(
                                              fontWeight: FontWeight.w600,
                                              color: tokens.textPrimary,
                                            ),
                                          ),
                                          const SizedBox(height: AppSpace.xs),
                                          Wrap(
                                            spacing: AppSpace.sm,
                                            runSpacing: AppSpace.xs,
                                            children: [
                                              BinChip(code: item.sku),
                                              if (item.binCode != null)
                                                BinChip(code: item.binCode!),
                                            ],
                                          ),
                                        ],
                                      ),
                                    ),
                                    if (!stackItemMeta) ...[
                                      const SizedBox(width: AppSpace.sm),
                                      Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.end,
                                        children: [
                                          Text(
                                            item.unitSymbol != null &&
                                                    item.unitSymbol!.isNotEmpty
                                                ? '${item.available} ${item.unitSymbol}'
                                                : '${item.available}',
                                            style: AppText.h2.copyWith(
                                              color: tokens.textPrimary,
                                              fontFeatures: const [
                                                FontFeature.tabularFigures(),
                                              ],
                                            ),
                                          ),
                                          const SizedBox(height: AppSpace.xs),
                                          StatusChip(
                                            label: item.health.value,
                                            tone: switch (item.health) {
                                              StockHealth.healthy =>
                                                StatusTone.healthy,
                                              StockHealth.low =>
                                                StatusTone.warning,
                                              StockHealth.out =>
                                                StatusTone.critical,
                                            },
                                          ),
                                        ],
                                      ),
                                    ],
                                  ],
                                ),
                                if (stackItemMeta) ...[
                                  const SizedBox(height: AppSpace.sm),
                                  Wrap(
                                    spacing: AppSpace.sm,
                                    runSpacing: AppSpace.xs,
                                    crossAxisAlignment:
                                        WrapCrossAlignment.center,
                                    children: [
                                      Text(
                                        item.unitSymbol != null &&
                                                item.unitSymbol!.isNotEmpty
                                            ? '${item.available} ${item.unitSymbol}'
                                            : '${item.available}',
                                        style: AppText.h2.copyWith(
                                          color: tokens.textPrimary,
                                          fontFeatures: const [
                                            FontFeature.tabularFigures(),
                                          ],
                                        ),
                                      ),
                                      StatusChip(
                                        label: item.health.value,
                                        tone: switch (item.health) {
                                          StockHealth.healthy =>
                                            StatusTone.healthy,
                                          StockHealth.low => StatusTone.warning,
                                          StockHealth.out => StatusTone.critical,
                                        },
                                      ),
                                    ],
                                  ),
                                ],
                                if (ratio != null) ...[
                                  const SizedBox(height: AppSpace.md),
                                  SegmentedPillBar(
                                    ratio: ratio,
                                    fillColor: color,
                                    height: 8,
                                    semanticLabel:
                                        '${item.itemName} stock ratio',
                                  ),
                                ],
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
    );
  }
}

class _ItemThumb extends StatelessWidget {
  const _ItemThumb({this.imageUrl});

  final String? imageUrl;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final resolved = imageUrl != null && imageUrl!.isNotEmpty
        ? Uri.parse(ApiConfig.baseUrl).resolve(imageUrl!).toString()
        : null;

    return Container(
      width: 48,
      height: 48,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: tokens.muted,
        borderRadius: BorderRadius.circular(AppRadius.bar),
      ),
      child: resolved != null
          ? CachedNetworkImage(
              imageUrl: resolved,
              fit: BoxFit.cover,
              memCacheWidth: 144,
              memCacheHeight: 144,
              fadeInDuration: const Duration(milliseconds: 120),
              errorWidget: (_, _, _) => Icon(
                Icons.inventory_2_outlined,
                color: tokens.textSecondary,
              ),
            )
          : Icon(Icons.inventory_2_outlined, color: tokens.textSecondary),
    );
  }
}

class _HealthFilterChip extends StatelessWidget {
  const _HealthFilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return InkWell(
      borderRadius: BorderRadius.circular(AppRadius.pill),
      onTap: () {
        AppTheme.hapticTap();
        onTap();
      },
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: AppTheme.minTouchTarget),
        child: Container(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpace.lg,
            vertical: AppSpace.sm,
          ),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: selected ? tokens.primaryPillBg : tokens.card,
            borderRadius: BorderRadius.circular(AppRadius.pill),
            border: Border.all(color: tokens.cardBorder),
          ),
          child: Text(
            label,
            style: AppText.label.copyWith(
              color: selected ? tokens.primaryPillFg : tokens.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}
