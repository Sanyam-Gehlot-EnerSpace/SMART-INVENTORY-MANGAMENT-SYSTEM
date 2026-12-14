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
import '../../home/presentation/home_controller.dart';
import '../../items/domain/stock_line.dart';
import '../../items/presentation/inventory_controller.dart';
import '../data/stock_in_repository.dart';

class ReceiveScreen extends ConsumerStatefulWidget {
  const ReceiveScreen({super.key, this.initialCode});

  final String? initialCode;

  @override
  ConsumerState<ReceiveScreen> createState() => _ReceiveScreenState();
}

class _ReceiveScreenState extends ConsumerState<ReceiveScreen> {
  final _codeController = TextEditingController();
  final _noteController = TextEditingController();
  final List<StockLineDraft> _lines = [];
  List<Bin> _bins = const [];
  bool _reviewStep = false;
  bool _lookingUp = false;
  String? _errorMessage;
  bool _canRetry = false;

  static const _draftKey = 'stock_in';

  @override
  void initState() {
    super.initState();
    _loadBins();
    if (widget.initialCode != null && widget.initialCode!.isNotEmpty) {
      _codeController.text = widget.initialCode!;
      Future.microtask(() => _addByCode(widget.initialCode!));
    } else {
      Future.microtask(_restoreDraft);
    }
  }

  Future<void> _restoreDraft() async {
    try {
      final draft = await ref.read(draftRepositoryProvider).loadDraft(_draftKey);
      if (!mounted || draft == null) return;
      final rawLines = draft['lines'] as List<dynamic>? ?? const [];
      setState(() {
        _lines
          ..clear()
          ..addAll(
            rawLines.map(
              (e) => StockLineDraft.fromJson(e as Map<String, dynamic>),
            ),
          );
        _noteController.text = draft['note'] as String? ?? '';
      });
    } catch (_) {
      // Ignore draft restore failure if storage unavailable.
    }
  }

  Future<void> _saveDraft() async {
    try {
      await ref.read(draftRepositoryProvider).saveDraft(_draftKey, {
        'lines': _lines.map((l) => l.toJson()).toList(),
        'note': _noteController.text,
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
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _loadBins() async {
    final locId = ref.read(authControllerProvider).selectedLocation?.id;
    if (locId == null) return;
    try {
      final bins = await ref.read(itemsRepositoryProvider).listBins(locId);
      if (mounted) setState(() => _bins = bins);
    } catch (_) {
      // Optional bin list; manual receipt still works without bins.
    }
  }

  Future<void> _addByCode(String rawCode) async {
    final code = rawCode.trim();
    if (code.isEmpty || _lookingUp) return;

    setState(() {
      _lookingUp = true;
      _errorMessage = null;
      _canRetry = false;
    });

    try {
      final lookup = await ref.read(itemsRepositoryProvider).lookupByCode(code);
      if (!mounted) return;
      final activeLocId =
          ref.read(authControllerProvider).selectedLocation?.id;
      final level = lookup.stock
          .where((s) => s.locationId == activeLocId)
          .followedBy(lookup.stock)
          .firstOrNull;

      final existingIndex =
          _lines.indexWhere((l) => l.itemId == lookup.item.id);
      setState(() {
        if (existingIndex >= 0) {
          _lines[existingIndex].qty += 1;
        } else {
          _lines.add(
            StockLineDraft(
              itemId: lookup.item.id,
              itemName: lookup.item.name,
              sku: lookup.item.sku,
              unitSymbol: level?.unitSymbol,
              binId: level?.binId,
              binCode: level?.binCode,
              qty: 1,
              available: level?.available,
            ),
          );
        }
        _codeController.clear();
      });
      await _saveDraft();
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _errorMessage = e.friendlyMessage);
      }
    } finally {
      if (mounted) {
        setState(() => _lookingUp = false);
      }
    }
  }

  Future<void> _confirmReceipt() async {
    final location = ref.read(authControllerProvider).selectedLocation;
    if (location == null || _lines.isEmpty) return;

    final undo = ref.read(undoSendServiceProvider);
    const scope = 'stock_in';
    if (undo.hasNoResponseFailureFor(scope)) {
      await undo.retryLastFailed();
      return;
    }

    final snapshotLines = _lines.map((l) => l.toInput()).toList();
    final note = _noteController.text;
    final fingerprint = jsonEncode({
      'locationId': location.id,
      'note': note,
      'lines': snapshotLines
          .map((l) => {'itemId': l.itemId, 'qty': l.qty, 'binId': l.binId})
          .toList(),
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
            label: 'receipt (${_lines.length} items)',
            scope: scope,
            bodyFingerprint: fingerprint,
            idempotencyKey: idempotencyKey,
            onCommit: (key) => ref.read(stockInRepositoryProvider).postStockIn(
                  locationId: location.id,
                  lines: snapshotLines,
                  note: note,
                  idempotencyKey: key,
                ),
            onSuccess: () {
              _clearDraft();
              ref.invalidate(inventoryStockProvider);
              ref.invalidate(homeControllerProvider);
              if (mounted) {
                navigator.maybePop();
              }
            },
            onError: (err) {
              if (!mounted) return;
              setState(() {
                _errorMessage = err is ApiException
                    ? err.friendlyMessage
                    : 'Failed to submit receipt.';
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
    final location = ref.watch(authControllerProvider).selectedLocation;
    final isOffline = ref.watch(isOfflineProvider);

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Receive Stock'),
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(32),
            child: Padding(
              padding: const EdgeInsets.only(bottom: AppSpace.sm),
              child: Text(
                _reviewStep ? 'Step 2 of 2 · Review' : 'Step 1 of 2 · Add Items',
                style: AppText.bodySm.copyWith(color: tokens.textSecondary),
              ),
            ),
          ),
        ),
        body: ListView(
          padding: const EdgeInsets.all(AppSpace.xl),
          children: [
            OfflineBanner(isOffline: isOffline),
            if (isOffline) const SizedBox(height: AppSpace.md),
            if (location != null) ...[
              GlassCard(
                padding: const EdgeInsets.all(AppSpace.lg),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      location.name,
                      style: AppText.body.copyWith(
                        fontWeight: FontWeight.w600,
                        color: tokens.textPrimary,
                      ),
                    ),
                    BinChip(code: location.code),
                  ],
                ),
              ),
              const SizedBox(height: AppSpace.md),
            ],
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
            if (!_reviewStep) ...[
              GlassCard(
                padding: const EdgeInsets.all(AppSpace.lg),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _codeController,
                        textInputAction: TextInputAction.search,
                        onSubmitted: _addByCode,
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
                        onPressed: _lookingUp
                            ? null
                            : () => _addByCode(_codeController.text),
                        child: _lookingUp
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child:
                                    CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('Add'),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpace.md),
              if (_lines.isEmpty)
                const AppEmptyState(
                  icon: Icons.move_to_inbox_rounded,
                  title: 'No items added yet',
                  subtitle: 'Enter a SKU or barcode above to receive stock.',
                )
              else
                ..._lines.map(
                  (line) => Padding(
                    padding: const EdgeInsets.only(bottom: AppSpace.md),
                    child: GlassCard(
                      padding: const EdgeInsets.all(AppSpace.lg),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(
                                  line.itemName,
                                  style: AppText.body.copyWith(
                                    fontWeight: FontWeight.w600,
                                    color: tokens.textPrimary,
                                  ),
                                ),
                              ),
                              IconButton(
                                tooltip: 'Remove item',
                                icon: const Icon(Icons.close_rounded),
                                onPressed: () =>
                                    setState(() => _lines.remove(line)),
                              ),
                            ],
                          ),
                          BinChip(code: line.sku),
                          const SizedBox(height: AppSpace.md),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              if (_bins.isNotEmpty)
                                DropdownButton<String?>(
                                  value: _bins.any((b) => b.id == line.binId)
                                      ? line.binId
                                      : null,
                                  hint: const Text('Bin (optional)'),
                                  items: [
                                    const DropdownMenuItem<String?>(
                                      value: null,
                                      child: Text('No bin'),
                                    ),
                                    ..._bins.map(
                                      (b) => DropdownMenuItem<String?>(
                                        value: b.id,
                                        child: Text(b.code, style: AppText.mono),
                                      ),
                                    ),
                                  ],
                                  onChanged: (val) => setState(() {
                                    line.binId = val;
                                    line.binCode = _bins
                                        .where((b) => b.id == val)
                                        .firstOrNull
                                        ?.code;
                                  }),
                                )
                              else
                                const SizedBox.shrink(),
                              QtyStepper(
                                value: line.qty,
                                min: 1,
                                unitSymbol: line.unitSymbol,
                                onChanged: (v) => setState(() => line.qty = v),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              const SizedBox(height: AppSpace.lg),
              AppTextField(
                controller: _noteController,
                label: 'Receipt note (optional)',
                hint: 'Supplier delivery batch',
              ),
              const SizedBox(height: AppSpace.xl),
              PillButton(
                label: 'Review Receipt',
                onPressed: _lines.isEmpty
                    ? null
                    : () => setState(() => _reviewStep = true),
              ),
            ] else ...[
              GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Receipt Summary',
                      style: AppText.h2.copyWith(color: tokens.textPrimary),
                    ),
                    const SizedBox(height: AppSpace.md),
                    ..._lines.map(
                      (l) => Padding(
                        padding: const EdgeInsets.only(bottom: AppSpace.sm),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '${l.itemName} (${l.sku})',
                                style: AppText.body
                                    .copyWith(color: tokens.textPrimary),
                              ),
                            ),
                            Text(
                              '+${l.qty}${l.unitSymbol != null ? ' ${l.unitSymbol}' : ''}',
                              style: AppText.mono
                                  .copyWith(color: AppColors.healthy),
                            ),
                          ],
                        ),
                      ),
                    ),
                    if (_noteController.text.trim().isNotEmpty) ...[
                      const SizedBox(height: AppSpace.sm),
                      Text(
                        'Note: ${_noteController.text.trim()}',
                        style: AppText.bodySm
                            .copyWith(color: tokens.textSecondary),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: AppSpace.lg),
              ListenableBuilder(
                listenable: ref.watch(undoSendServiceProvider),
                builder: (context, _) {
                  final undo = ref.read(undoSendServiceProvider);
                  final busy = undo.hasPending || undo.isSending;
                  return PillButton(
                    label: 'Confirm Receipt',
                    isLoading: undo.isSending,
                    onPressed: isOffline || busy ? null : _confirmReceipt,
                  );
                },
              ),
              const SizedBox(height: AppSpace.sm),
              PillButton(
                label: 'Back to Edit',
                variant: PillButtonVariant.secondary,
                showArrow: false,
                onPressed: () => setState(() => _reviewStep = false),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
