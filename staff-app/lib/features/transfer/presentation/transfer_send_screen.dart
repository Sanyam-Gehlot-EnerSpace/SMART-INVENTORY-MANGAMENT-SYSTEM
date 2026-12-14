import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/location.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/connectivity_provider.dart';
import '../../../core/network/undo_send_service.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../items/domain/stock_line.dart';
import '../../items/presentation/inventory_controller.dart';
import '../data/transfer_repository.dart';

class TransferSendScreen extends ConsumerStatefulWidget {
  const TransferSendScreen({super.key});

  @override
  ConsumerState<TransferSendScreen> createState() => _TransferSendScreenState();
}

class _TransferSendScreenState extends ConsumerState<TransferSendScreen> {
  final _codeController = TextEditingController();
  final List<StockLineDraft> _lines = [];
  String? _toLocationId;
  bool _lookingUp = false;
  String? _errorMessage;
  bool _canRetry = false;

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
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
      final existing = _lines.indexWhere((l) => l.itemId == lookup.item.id);
      setState(() {
        if (existing >= 0) {
          _lines[existing].qty += 1;
        } else {
          _lines.add(
            StockLineDraft(
              itemId: lookup.item.id,
              itemName: lookup.item.name,
              sku: lookup.item.sku,
              qty: 1,
            ),
          );
        }
        _codeController.clear();
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _errorMessage = e.friendlyMessage);
    } finally {
      if (mounted) setState(() => _lookingUp = false);
    }
  }

  Future<void> _confirmSend() async {
    final fromLoc = ref.read(authControllerProvider).selectedLocation;
    if (fromLoc == null || _toLocationId == null || _lines.isEmpty) return;

    final undo = ref.read(undoSendServiceProvider);
    const scope = 'transfer_send';
    if (undo.hasNoResponseFailureFor(scope)) {
      await undo.retryLastFailed();
      return;
    }

    final snapshotLines = _lines.map((l) => l.toInput()).toList();
    final toLocId = _toLocationId!;
    final fingerprint = jsonEncode({
      'fromLocationId': fromLoc.id,
      'toLocationId': toLocId,
      'lines': snapshotLines
          .map((l) => {'itemId': l.itemId, 'qty': l.qty})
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
            label: 'transfer (${_lines.length} items)',
            scope: scope,
            bodyFingerprint: fingerprint,
            idempotencyKey: idempotencyKey,
            onCommit: (key) =>
                ref.read(transferRepositoryProvider).createTransfer(
                      fromLocationId: fromLoc.id,
                      toLocationId: toLocId,
                      lines: snapshotLines,
                      idempotencyKey: key,
                    ),
            onSuccess: () {
              ref.invalidate(transfersListProvider);
              ref.invalidate(inventoryStockProvider);
              if (mounted) navigator.maybePop();
            },
            onError: (err) {
              if (!mounted) return;
              setState(() {
                _errorMessage = err is ApiException
                    ? err.friendlyMessage
                    : 'Failed to create transfer.';
                _canRetry = true;
              });
            },
          ),
          messenger: messenger,
        );
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final isOffline = ref.watch(isOfflineProvider);
    final fromLoc = authState.selectedLocation;
    final destinationsAsync = ref.watch(destinationLocationsProvider);
    final destinations = (destinationsAsync.value ?? const <Location>[])
        .where((l) => l.active && l.id != fromLoc?.id)
        .toList();
    final validSelectedDest =
        destinations.any((l) => l.id == _toLocationId) ? _toLocationId : null;
    final tokens = context.tokens;

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(title: const Text('Send Transfer')),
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
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'From: ${fromLoc?.name ?? 'Unknown'}',
                    style: AppText.body.copyWith(
                      fontWeight: FontWeight.w600,
                      color: tokens.textPrimary,
                    ),
                  ),
                  const SizedBox(height: AppSpace.md),
                  DropdownButtonFormField<String>(
                    initialValue: validSelectedDest,
                    decoration: const InputDecoration(labelText: 'Destination'),
                    items: destinations
                        .map<DropdownMenuItem<String>>(
                          (Location loc) => DropdownMenuItem(
                            value: loc.id,
                            child: Text('${loc.name} (${loc.code})'),
                          ),
                        )
                        .toList(),
                    onChanged: (val) => setState(() => _toLocationId = val),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpace.md),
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
                      child: const Text('Add'),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpace.md),
            ..._lines.map(
              (line) => Padding(
                padding: const EdgeInsets.only(bottom: AppSpace.md),
                child: GlassCard(
                  padding: const EdgeInsets.all(AppSpace.lg),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              line.itemName,
                              style: AppText.body.copyWith(
                                fontWeight: FontWeight.w600,
                                color: tokens.textPrimary,
                              ),
                            ),
                            const SizedBox(height: AppSpace.xs),
                            BinChip(code: line.sku),
                          ],
                        ),
                      ),
                      QtyStepper(
                        value: line.qty,
                        min: 1,
                        onChanged: (v) => setState(() => line.qty = v),
                      ),
                      IconButton(
                        tooltip: 'Remove item',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () => setState(() => _lines.remove(line)),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: AppSpace.xl),
            ListenableBuilder(
              listenable: ref.watch(undoSendServiceProvider),
              builder: (context, _) {
                final undo = ref.read(undoSendServiceProvider);
                final busy = undo.hasPending || undo.isSending;
                return PillButton(
                  label: 'Send Transfer',
                  isLoading: undo.isSending,
                  onPressed: !isOffline &&
                          !busy &&
                          _toLocationId != null &&
                          _lines.isNotEmpty
                      ? _confirmSend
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
