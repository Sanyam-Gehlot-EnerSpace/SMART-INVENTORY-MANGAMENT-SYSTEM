import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/master_data.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/connectivity_provider.dart';
import '../../../core/network/undo_send_service.dart';
import '../../../core/storage/draft_repository.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../items/domain/item.dart';
import '../../items/presentation/inventory_controller.dart';
import '../data/transfer_repository.dart';

class BinMoveScreen extends ConsumerStatefulWidget {
  const BinMoveScreen({super.key, this.initialSku});

  final String? initialSku;

  @override
  ConsumerState<BinMoveScreen> createState() => _BinMoveScreenState();
}

class _BinMoveScreenState extends ConsumerState<BinMoveScreen> {
  final _codeController = TextEditingController();
  Item? _item;
  List<Bin> _bins = const [];
  String? _fromBinId;
  String? _toBinId;
  num _qty = 1;
  bool _loading = false;
  String? _errorMessage;
  bool _canRetry = false;

  static const _draftKey = 'bin_move';

  @override
  void initState() {
    super.initState();
    _loadBins();
    if (widget.initialSku != null && widget.initialSku!.isNotEmpty) {
      _codeController.text = widget.initialSku!;
      Future.microtask(() => _lookupItem(widget.initialSku!));
    } else {
      Future.microtask(_restoreDraft);
    }
  }

  Future<void> _restoreDraft() async {
    try {
      final draft = await ref.read(draftRepositoryProvider).loadDraft(_draftKey);
      if (!mounted || draft == null) return;
      final sku = draft['sku'] as String?;
      if (sku != null && sku.isNotEmpty) {
        _codeController.text = sku;
        await _lookupItem(sku);
      }
      if (!mounted) return;
      setState(() {
        _fromBinId = draft['fromBinId'] as String?;
        _toBinId = draft['toBinId'] as String?;
        _qty = draft['qty'] as num? ?? 1;
      });
    } catch (_) {}
  }

  Future<void> _saveDraft() async {
    try {
      await ref.read(draftRepositoryProvider).saveDraft(_draftKey, {
        'sku': _item?.sku ?? _codeController.text.trim(),
        'fromBinId': _fromBinId,
        'toBinId': _toBinId,
        'qty': _qty,
      });
    } catch (_) {}
  }

  Future<void> _clearDraft() async {
    try {
      await ref.read(draftRepositoryProvider).clearDraft(_draftKey);
    } catch (_) {}
  }

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _loadBins() async {
    final locId = ref.read(authControllerProvider).selectedLocation?.id;
    if (locId == null) return;
    try {
      final bins = await ref.read(itemsRepositoryProvider).listBins(locId);
      if (mounted) setState(() => _bins = bins);
    } catch (_) {
      // Handled via empty bins state if unavailable.
    }
  }

  Future<void> _lookupItem(String rawCode) async {
    final code = rawCode.trim();
    if (code.isEmpty || _loading) return;

    setState(() {
      _loading = true;
      _errorMessage = null;
      _canRetry = false;
    });

    try {
      final lookup = await ref.read(itemsRepositoryProvider).lookupByCode(code);
      if (!mounted) return;
      final locId = ref.read(authControllerProvider).selectedLocation?.id;
      final level = lookup.stock
          .where((s) => s.locationId == locId)
          .followedBy(lookup.stock)
          .firstOrNull;
      setState(() {
        _item = lookup.item;
        if (level?.binId != null && _bins.any((b) => b.id == level!.binId)) {
          _fromBinId = level!.binId;
        }
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _errorMessage = e.friendlyMessage);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _confirmMove() async {
    final loc = ref.read(authControllerProvider).selectedLocation;
    if (loc == null ||
        _item == null ||
        _fromBinId == null ||
        _toBinId == null) {
      return;
    }

    final undo = ref.read(undoSendServiceProvider);
    const scope = 'bin_move';
    if (undo.hasNoResponseFailureFor(scope)) {
      await undo.retryLastFailed();
      return;
    }

    if (_fromBinId == _toBinId) {
      setState(() {
        _errorMessage = 'Destination bin must differ from source bin.';
        _canRetry = false;
      });
      return;
    }

    final item = _item!;
    final fromBinId = _fromBinId!;
    final toBinId = _toBinId!;
    final qty = _qty;
    final fingerprint = jsonEncode({
      'locationId': loc.id,
      'itemId': item.id,
      'fromBinId': fromBinId,
      'toBinId': toBinId,
      'qty': qty,
    });
    final idempotencyKey = undo.resolveKey(
      scope: scope,
      bodyFingerprint: fingerprint,
      generateKey: () => ref.read(dioClientProvider).newIdempotencyKey(),
    );
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);

    setState(() {
      _errorMessage = null;
      _canRetry = false;
    });

    await undo.schedule(
          PendingAction(
            label: 'bin move (${item.sku})',
            scope: scope,
            bodyFingerprint: fingerprint,
            idempotencyKey: idempotencyKey,
            onCommit: (key) => ref.read(transferRepositoryProvider).postBinMove(
                  locationId: loc.id,
                  itemId: item.id,
                  fromBinId: fromBinId,
                  toBinId: toBinId,
                  qty: qty,
                  idempotencyKey: key,
                ),
            onSuccess: () {
              _clearDraft();
              ref.invalidate(inventoryStockProvider);
              if (mounted) navigator.maybePop();
            },
            onError: (err) {
              if (!mounted) return;
              setState(() {
                _errorMessage = err is ApiException
                    ? err.friendlyMessage
                    : 'Failed to move stock.';
                _canRetry = true;
              });
            },
          ),
          messenger: messenger,
        );
  }

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final isOffline = ref.watch(isOfflineProvider);

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(title: const Text('Bin Move')),
        body: ListView(
          padding: const EdgeInsets.all(AppSpace.xl),
          children: [
            OfflineBanner(isOffline: isOffline),
            if (isOffline) const SizedBox(height: AppSpace.md),
            if (_errorMessage != null) ...[
              Container(
                padding: const EdgeInsets.all(AppSpace.md),
                decoration: BoxDecoration(
                  color: AppColors.criticalBg,
                  borderRadius: BorderRadius.circular(AppRadius.inner),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      _errorMessage!,
                      style: AppText.bodySm.copyWith(
                        color: AppColors.critical,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (_canRetry) ...[
                      const SizedBox(height: AppSpace.sm),
                      PillButton(
                        label: 'Retry',
                        variant: PillButtonVariant.secondary,
                        showArrow: false,
                        height: AppTheme.minTouchTarget,
                        onPressed: () => ref
                            .read(undoSendServiceProvider)
                            .retryLastFailed(),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: AppSpace.md),
            ],
            GlassCard(
              padding: const EdgeInsets.all(AppSpace.lg),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _codeController,
                      textInputAction: TextInputAction.search,
                      onSubmitted: _lookupItem,
                      decoration: InputDecoration(
                        hintText: 'Enter barcode or SKU',
                        border: OutlineInputBorder(
                          borderRadius:
                              BorderRadius.circular(AppRadius.inner),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpace.sm),
                  SizedBox(
                    height: AppTheme.minTouchTarget,
                    child: FilledButton(
                      onPressed: _loading
                          ? null
                          : () => _lookupItem(_codeController.text),
                      child: const Text('Select'),
                    ),
                  ),
                ],
              ),
            ),
            if (_item != null) ...[
              const SizedBox(height: AppSpace.md),
              GlassCard(
                padding: const EdgeInsets.all(AppSpace.lg),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _item!.name,
                      style: AppText.h2.copyWith(color: tokens.textPrimary),
                    ),
                    const SizedBox(height: AppSpace.xs),
                    BinChip(code: _item!.sku),
                  ],
                ),
              ),
            ],
            const SizedBox(height: AppSpace.md),
            GlassCard(
              padding: const EdgeInsets.all(AppSpace.lg),
              child: Column(
                children: [
                  DropdownButtonFormField<String>(
                    initialValue: _fromBinId,
                    decoration: const InputDecoration(labelText: 'From Bin'),
                    items: _bins
                        .map(
                          (b) => DropdownMenuItem(
                            value: b.id,
                            child: Text(b.code, style: AppText.mono),
                          ),
                        )
                        .toList(),
                    onChanged: (val) {
                      setState(() => _fromBinId = val);
                      _saveDraft();
                    },
                  ),
                  const SizedBox(height: AppSpace.md),
                  DropdownButtonFormField<String>(
                    initialValue: _toBinId,
                    decoration: const InputDecoration(labelText: 'To Bin'),
                    items: _bins
                        .map(
                          (b) => DropdownMenuItem(
                            value: b.id,
                            child: Text(b.code, style: AppText.mono),
                          ),
                        )
                        .toList(),
                    onChanged: (val) {
                      setState(() => _toBinId = val);
                      _saveDraft();
                    },
                  ),
                  const SizedBox(height: AppSpace.lg),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Quantity',
                        style: AppText.body.copyWith(color: tokens.textPrimary),
                      ),
                      QtyStepper(
                        value: _qty,
                        min: 1,
                        onChanged: (v) {
                          setState(() => _qty = v);
                          _saveDraft();
                        },
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpace.xl),
            ListenableBuilder(
              listenable: ref.watch(undoSendServiceProvider),
              builder: (context, _) {
                final undo = ref.read(undoSendServiceProvider);
                final busy = undo.hasPending || undo.isSending;
                return PillButton(
                  label: 'Move Stock',
                  isLoading: undo.isSending,
                  onPressed: !isOffline &&
                          !busy &&
                          _item != null &&
                          _fromBinId != null &&
                          _toBinId != null
                      ? _confirmMove
                      : null,
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
