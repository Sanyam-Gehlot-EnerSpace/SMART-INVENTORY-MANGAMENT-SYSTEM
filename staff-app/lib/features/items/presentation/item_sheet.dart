import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../core/network/api_config.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/stock_level.dart';
import 'inventory_controller.dart';

Future<void> showItemDetailSheet(
  BuildContext context, {
  required ItemLookupResult lookup,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => ItemSheet(lookup: lookup),
  );
}

class ItemSheet extends ConsumerStatefulWidget {
  const ItemSheet({super.key, required this.lookup});

  final ItemLookupResult lookup;

  @override
  ConsumerState<ItemSheet> createState() => _ItemSheetState();
}

class _ItemSheetState extends ConsumerState<ItemSheet> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final activeLocId =
        ref.watch(authControllerProvider).selectedLocation?.id;
    final stock = widget.lookup.stock;
    final primaryLevel = stock
        .where((s) => s.locationId == activeLocId)
        .followedBy(stock)
        .firstOrNull;
    final totalOnHand = stock.fold<num>(0, (sum, s) => sum + s.onHand);
    final totalAvailable = stock.fold<num>(0, (sum, s) => sum + s.available);
    final totalReserved = stock.fold<num>(0, (sum, s) => sum + s.reserved);
    final totalDamaged = stock.fold<num>(0, (sum, s) => sum + s.damaged);
    final totalInTransit = stock.fold<num>(0, (sum, s) => sum + s.inTransit);
    final unitSymbol = primaryLevel?.unitSymbol;
    final health = primaryLevel?.health ?? StockHealth.healthy;

    return Align(
      alignment: Alignment.bottomCenter,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 680),
        child: DraggableScrollableSheet(
          initialChildSize: 0.7,
          minChildSize: 0.45,
          maxChildSize: 0.92,
          expand: false,
          builder: (context, scrollController) {
            return Container(
          decoration: BoxDecoration(
            color: tokens.cardRaised,
            borderRadius: const BorderRadius.vertical(
              top: Radius.circular(AppRadius.card),
            ),
            boxShadow: AppShadow.float,
          ),
          child: Column(
            children: [
              const SizedBox(height: AppSpace.sm),
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: tokens.muted,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
              ),
              Expanded(
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.all(AppSpace.xl),
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 56,
                          height: 56,
                          clipBehavior: Clip.antiAlias,
                          decoration: BoxDecoration(
                            color: tokens.muted,
                            borderRadius:
                                BorderRadius.circular(AppRadius.inner),
                          ),
                          child: widget.lookup.item.imageUrl != null &&
                                  widget.lookup.item.imageUrl!.isNotEmpty
                              ? CachedNetworkImage(
                                  imageUrl: Uri.parse(ApiConfig.baseUrl)
                                      .resolve(widget.lookup.item.imageUrl!)
                                      .toString(),
                                  fit: BoxFit.cover,
                                  memCacheWidth: 168,
                                  memCacheHeight: 168,
                                  fadeInDuration:
                                      const Duration(milliseconds: 120),
                                  errorWidget: (_, _, _) => Icon(
                                    Icons.inventory_2_outlined,
                                    color: tokens.textSecondary,
                                  ),
                                )
                              : Icon(
                                  Icons.inventory_2_outlined,
                                  color: tokens.textSecondary,
                                ),
                        ),
                        const SizedBox(width: AppSpace.md),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                widget.lookup.item.name,
                                style: AppText.h2.copyWith(
                                  color: tokens.textPrimary,
                                ),
                              ),
                              const SizedBox(height: AppSpace.xs),
                              Wrap(
                                spacing: AppSpace.sm,
                                runSpacing: AppSpace.xs,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                children: [
                                  BinChip(code: widget.lookup.item.sku),
                                  StatusChip(
                                    label: health.value,
                                    tone: _healthTone(health),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpace.xl),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      children: [
                        Text(
                          _fmtQty(totalOnHand),
                          style: AppText.displayLg.copyWith(
                            color: tokens.textPrimary,
                          ),
                        ),
                        const SizedBox(width: AppSpace.sm),
                        Flexible(
                          child: Text(
                            unitSymbol != null && unitSymbol.isNotEmpty
                                ? 'on hand ($unitSymbol)'
                                : 'on hand',
                            style: AppText.bodySm.copyWith(
                              color: tokens.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpace.md),
                    Wrap(
                      spacing: AppSpace.sm,
                      runSpacing: AppSpace.sm,
                      children: [
                        _MetricChip(label: 'Available', value: _fmtQty(totalAvailable)),
                        _MetricChip(label: 'Reserved', value: _fmtQty(totalReserved)),
                        _MetricChip(label: 'Damaged', value: _fmtQty(totalDamaged)),
                        _MetricChip(label: 'In Transit', value: _fmtQty(totalInTransit)),
                      ],
                    ),
                    const SizedBox(height: AppSpace.xl),
                    _SegmentedTabs(
                      labels: const ['Locations', 'Movements', 'Info'],
                      selectedIndex: _tabIndex,
                      onChanged: (idx) {
                        AppTheme.hapticTap();
                        setState(() => _tabIndex = idx);
                      },
                    ),
                    const SizedBox(height: AppSpace.lg),
                    if (_tabIndex == 0) _LocationsTab(stock: stock),
                    if (_tabIndex == 1)
                      _MovementsTab(itemId: widget.lookup.item.id),
                    if (_tabIndex == 2) _InfoTab(lookup: widget.lookup),
                  ],
                ),
              ),
              SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpace.xl,
                    AppSpace.sm,
                    AppSpace.xl,
                    AppSpace.lg,
                  ),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        PillButton(
                          label: 'Stock In',
                          variant: PillButtonVariant.primary,
                          showArrow: false,
                          expand: false,
                          height: AppTheme.minTouchTarget,
                          onPressed: () {
                            final item = widget.lookup.item;
                            Navigator.of(context).pop();
                            GoRouter.of(context).push(
                              '/stock-in?sku=${Uri.encodeComponent(item.sku)}',
                            );
                          },
                        ),
                        const SizedBox(width: AppSpace.sm),
                        PillButton(
                          label: 'Stock Out',
                          variant: PillButtonVariant.secondary,
                          showArrow: false,
                          expand: false,
                          height: AppTheme.minTouchTarget,
                          onPressed: () {
                            final item = widget.lookup.item;
                            Navigator.of(context).pop();
                            GoRouter.of(context).push(
                              '/stock-out?sku=${Uri.encodeComponent(item.sku)}',
                            );
                          },
                        ),
                        const SizedBox(width: AppSpace.sm),
                        PillButton(
                          label: 'Move',
                          variant: PillButtonVariant.secondary,
                          showArrow: false,
                          expand: false,
                          height: AppTheme.minTouchTarget,
                          onPressed: () {
                            final item = widget.lookup.item;
                            Navigator.of(context).pop();
                            GoRouter.of(context).push(
                              '/bin-move?sku=${Uri.encodeComponent(item.sku)}',
                            );
                          },
                        ),
                        const SizedBox(width: AppSpace.sm),
                        PillButton(
                          label: 'Adjust',
                          variant: PillButtonVariant.secondary,
                          showArrow: false,
                          expand: false,
                          height: AppTheme.minTouchTarget,
                          onPressed: () {
                            final item = widget.lookup.item;
                            Navigator.of(context).pop();
                            GoRouter.of(context).push(
                              '/requests/new?type=ADJUSTMENT&sku=${Uri.encodeComponent(item.sku)}',
                            );
                          },
                        ),
                        const SizedBox(width: AppSpace.sm),
                        PillButton(
                          label: 'Report',
                          variant: PillButtonVariant.ghost,
                          showArrow: false,
                          expand: false,
                          height: AppTheme.minTouchTarget,
                          onPressed: () {
                            final item = widget.lookup.item;
                            Navigator.of(context).pop();
                            GoRouter.of(context).push(
                              '/requests/new?type=DAMAGE&sku=${Uri.encodeComponent(item.sku)}',
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    ),
    ),
    );
  }

  StatusTone _healthTone(StockHealth health) {
    return switch (health) {
      StockHealth.healthy => StatusTone.healthy,
      StockHealth.low => StatusTone.warning,
      StockHealth.out => StatusTone.critical,
    };
  }
}

class _LocationsTab extends StatelessWidget {
  const _LocationsTab({required this.stock});

  final List<StockLevel> stock;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    if (stock.isEmpty) {
      return Text(
        'No stock records for this item.',
        style: AppText.bodySm.copyWith(color: tokens.textSecondary),
      );
    }

    return Column(
      children: stock
          .map(
            (s) => Padding(
              padding: const EdgeInsets.only(bottom: AppSpace.sm),
              child: Container(
                padding: const EdgeInsets.all(AppSpace.md),
                decoration: BoxDecoration(
                  color: tokens.card,
                  borderRadius: BorderRadius.circular(AppRadius.inner),
                  border: Border.all(color: tokens.cardBorder),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (s.locationName != null &&
                              s.locationName!.isNotEmpty) ...[
                            Text(
                              s.locationName!,
                              style: AppText.body.copyWith(
                                fontWeight: FontWeight.w600,
                                color: tokens.textPrimary,
                              ),
                            ),
                            const SizedBox(height: AppSpace.xs),
                          ],
                          if (s.binCode != null)
                            BinChip(code: s.binCode!)
                          else if (s.locationName == null)
                            Text(
                              s.locationId,
                              style: AppText.mono.copyWith(
                                color: tokens.textPrimary,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          const SizedBox(height: AppSpace.xs),
                          Text(
                            'Available ${_fmtQty(s.available)} · On hand ${_fmtQty(s.onHand)}',
                            style: AppText.bodySm.copyWith(
                              color: tokens.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: AppSpace.sm),
                    StatusChip(
                      label: s.health.value,
                      tone: switch (s.health) {
                        StockHealth.healthy => StatusTone.healthy,
                        StockHealth.low => StatusTone.warning,
                        StockHealth.out => StatusTone.critical,
                      },
                    ),
                  ],
                ),
              ),
            ),
          )
          .toList(),
    );
  }
}

class _MovementsTab extends ConsumerWidget {
  const _MovementsTab({required this.itemId});

  final String itemId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncMoves = ref.watch(itemMovementsProvider(itemId));
    final tokens = context.tokens;

    return asyncMoves.when(
      loading: () => const AppSkeleton(count: 2, height: 56),
      error: (err, _) => AppErrorState(
        message: err is ApiException
            ? err.friendlyMessage
            : 'Unable to load movements.',
        onRetry: () => ref.invalidate(itemMovementsProvider(itemId)),
      ),
      data: (moves) {
        if (moves.isEmpty) {
          return Text(
            'No movements recorded for this item.',
            style: AppText.bodySm.copyWith(color: tokens.textSecondary),
          );
        }

        final fmt = DateFormat.MMMd().add_jm();
        return Column(
          children: moves
              .map(
                (m) => Padding(
                  padding: const EdgeInsets.only(bottom: AppSpace.sm),
                  child: Container(
                    padding: const EdgeInsets.all(AppSpace.md),
                    decoration: BoxDecoration(
                      color: tokens.card,
                      borderRadius: BorderRadius.circular(AppRadius.inner),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                m.type,
                                style: AppText.body.copyWith(
                                  fontWeight: FontWeight.w600,
                                  color: tokens.textPrimary,
                                ),
                              ),
                              Text(
                                '${m.userName} · ${fmt.format(m.createdAt.toLocal())}',
                                style: AppText.bodySm.copyWith(
                                  color: tokens.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Text(
                          '${m.qty > 0 ? '+' : ''}${_fmtQty(m.qty)}',
                          style: AppText.mono.copyWith(
                            color: m.qty >= 0
                                ? AppColors.healthy
                                : AppColors.critical,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              )
              .toList(),
        );
      },
    );
  }
}

class _InfoTab extends ConsumerWidget {
  const _InfoTab({required this.lookup});

  final ItemLookupResult lookup;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final item = lookup.item;
    final canViewCost =
        ref.watch(authControllerProvider).user?.permissions.viewCost ?? false;
    return Column(
      children: [
        _InfoRow(label: 'SKU', value: item.sku, mono: true),
        if (item.barcode != null && item.barcode!.isNotEmpty)
          _InfoRow(label: 'Barcode', value: item.barcode!, mono: true),
        if (item.sellingPrice != null)
          _InfoRow(label: 'Selling Price', value: item.sellingPrice!),
        if (canViewCost && item.costPrice != null)
          _InfoRow(label: 'Cost Price', value: item.costPrice!),
      ],
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.label,
    required this.value,
    this.mono = false,
  });

  final String label;
  final String value;
  final bool mono;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpace.xs),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: AppText.bodySm.copyWith(color: tokens.textSecondary),
          ),
          const SizedBox(width: AppSpace.sm),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: (mono ? AppText.mono : AppText.body).copyWith(
                color: tokens.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MetricChip extends StatelessWidget {
  const _MetricChip({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpace.md,
        vertical: AppSpace.xs,
      ),
      decoration: BoxDecoration(
        color: tokens.muted,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Text(
        '$label: $value',
        style: AppText.label.copyWith(color: tokens.textPrimary),
      ),
    );
  }
}

class _SegmentedTabs extends StatelessWidget {
  const _SegmentedTabs({
    required this.labels,
    required this.selectedIndex,
    required this.onChanged,
  });

  final List<String> labels;
  final int selectedIndex;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: tokens.muted,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        children: List.generate(labels.length, (i) {
          final selected = i == selectedIndex;
          return Expanded(
            child: InkWell(
              borderRadius: BorderRadius.circular(AppRadius.pill),
              onTap: () => onChanged(i),
              child: ConstrainedBox(
                constraints: const BoxConstraints(
                  minHeight: AppTheme.minTouchTarget - 8,
                ),
                child: AnimatedContainer(
                  duration:
                      AppTheme.motionDuration(context, AppTheme.motionFast),
                  curve: AppTheme.softEase,
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: AppSpace.xs),
                  decoration: BoxDecoration(
                    color: selected ? tokens.primaryPillBg : Colors.transparent,
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                  ),
                  child: Text(
                    labels[i],
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.label.copyWith(
                      color: selected
                          ? tokens.primaryPillFg
                          : tokens.textSecondary,
                    ),
                  ),
                ),
              ),
            ),
          );
        }),
      ),
    );
  }
}

String _fmtQty(num value) {
  if (value == value.toInt()) {
    return value.toInt().toString();
  }
  return value.toStringAsFixed(2);
}
