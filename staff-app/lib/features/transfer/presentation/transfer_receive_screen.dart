import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/network/connectivity_provider.dart';
import '../../../core/network/undo_send_service.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../home/presentation/home_controller.dart';
import '../../items/presentation/inventory_controller.dart';
import '../data/transfer_repository.dart';
import '../domain/transfer.dart';

class TransferReceiveScreen extends ConsumerStatefulWidget {
  const TransferReceiveScreen({super.key, required this.transferId});

  final String transferId;

  @override
  ConsumerState<TransferReceiveScreen> createState() =>
      _TransferReceiveScreenState();
}

class _TransferReceiveScreenState extends ConsumerState<TransferReceiveScreen> {
  Transfer? _transfer;
  final Map<String, num> _receivedQty = {};
  bool _loading = true;
  String? _errorMessage;
  bool _canRetry = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });
    try {
      final transfer = await ref
          .read(transferRepositoryProvider)
          .getTransfer(widget.transferId);
      if (!mounted) return;
      setState(() {
        _transfer = transfer;
        for (final line in transfer.lines) {
          _receivedQty[line.itemId] = line.receivedQty ?? line.sentQty;
        }
        _loading = false;
      });
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.friendlyMessage;
          _loading = false;
        });
      }
    }
  }

  Future<void> _confirmReceive() async {
    final transfer = _transfer;
    if (transfer == null) return;

    final undo = ref.read(undoSendServiceProvider);
    final scope = 'transfer_receive:${transfer.id}';
    if (undo.hasNoResponseFailureFor(scope)) {
      await undo.retryLastFailed();
      return;
    }

    final payloadLines = transfer.lines
        .map(
          (l) => {
            'itemId': l.itemId,
            'receivedQty': _receivedQty[l.itemId] ?? l.sentQty,
          },
        )
        .toList();
    final fingerprint = jsonEncode({
      'transferId': transfer.id,
      'lines': payloadLines,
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
            label: 'transfer receipt ${transfer.number}',
            scope: scope,
            bodyFingerprint: fingerprint,
            idempotencyKey: idempotencyKey,
            onCommit: (key) =>
                ref.read(transferRepositoryProvider).receiveTransfer(
                      transferId: transfer.id,
                      lines: payloadLines,
                      idempotencyKey: key,
                    ),
            onSuccess: () {
              ref.invalidate(transfersListProvider);
              ref.invalidate(inventoryStockProvider);
              ref.invalidate(homeControllerProvider);
              if (mounted) navigator.maybePop();
            },
            onError: (err) {
              if (!mounted) return;
              setState(() {
                _errorMessage = err is ApiException
                    ? err.friendlyMessage
                    : 'Failed to receive transfer.';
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
        appBar: AppBar(title: const Text('Receive Transfer')),
        body: _loading
            ? Padding(
                padding: AppTheme.pagePadding(context),
                child: const AppSkeleton(count: 3, height: 84),
              )
            : _transfer == null
                ? Padding(
                    padding: AppTheme.pagePadding(context),
                    child: AppErrorState(
                      message: _errorMessage ?? 'Transfer not found.',
                      onRetry: _load,
                    ),
                  )
                : ListView(
                    padding: AppTheme.pagePadding(context),
                    children: [
                        OfflineBanner(isOffline: isOffline),
                        if (isOffline) const SizedBox(height: AppSpace.md),
                        if (_errorMessage != null) ...[
                          Container(
                            padding: const EdgeInsets.all(AppSpace.md),
                            decoration: BoxDecoration(
                              color: AppColors.criticalBg,
                              borderRadius:
                                  BorderRadius.circular(AppRadius.inner),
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
                          child: SizedBox(
                            width: double.infinity,
                            child: Wrap(
                              spacing: AppSpace.sm,
                              runSpacing: AppSpace.xs,
                              alignment: WrapAlignment.spaceBetween,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                BinChip(code: _transfer!.number),
                                StatusChip(
                                  label: _transfer!.status.value,
                                  tone: StatusTone.info,
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpace.md),
                        ..._transfer!.lines.map(
                          (line) => Padding(
                            padding: const EdgeInsets.only(bottom: AppSpace.md),
                            child: GlassCard(
                              padding: const EdgeInsets.all(AppSpace.lg),
                              child: SizedBox(
                                width: double.infinity,
                                child: Wrap(
                                  spacing: AppSpace.md,
                                  runSpacing: AppSpace.sm,
                                  alignment: WrapAlignment.spaceBetween,
                                  crossAxisAlignment:
                                      WrapCrossAlignment.center,
                                  children: [
                                    ConstrainedBox(
                                      constraints: const BoxConstraints(
                                        minWidth: 140,
                                        maxWidth: 360,
                                      ),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            line.itemName,
                                            style: AppText.body.copyWith(
                                              fontWeight: FontWeight.w600,
                                              color: tokens.textPrimary,
                                            ),
                                          ),
                                          const SizedBox(height: AppSpace.xs),
                                          Text(
                                            'Sent: ${line.sentQty}',
                                            style: AppText.bodySm.copyWith(
                                              color: tokens.textSecondary,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    QtyStepper(
                                      value: _receivedQty[line.itemId] ??
                                          line.sentQty,
                                      min: 0,
                                      onChanged: (v) => setState(
                                        () => _receivedQty[line.itemId] = v,
                                      ),
                                    ),
                                  ],
                                ),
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
                              label: 'Confirm Receipt',
                              isLoading: undo.isSending,
                              onPressed: isOffline || busy
                                  ? null
                                  : _confirmReceive,
                            );
                          },
                        ),
                      ],
                    ),
      ),
    );
  }
}
