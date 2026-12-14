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
import '../data/stock_out_repository.dart';

class IssueScreen extends ConsumerStatefulWidget {
  const IssueScreen({super.key, this.initialCode});

  final String? initialCode;

  @override
  ConsumerState<IssueScreen> createState() => _IssueScreenState();
}

class _IssueScreenState extends ConsumerState<IssueScreen> {
  final _codeController = TextEditingController();
  final _noteController = TextEditingController();
  final List<StockLineDraft> _lines = [];
  List<ReasonCode> _reasons = const [];

  IssuePurpose _purpose = IssuePurpose.sale;
  String? _selectedReasonCode;
  bool _lookingUp = false;
  String? _errorMessage;
  bool _canRetry = false;

  static const _draftKey = 'stock_out';

  @override
  void initState() {
    super.initState();
    _loadReasons();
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
      final purposeRaw = draft['purpose'] as String?;
      setState(() {
        _lines
          ..clear()
          ..addAll(
            rawLines.map(
              (e) => StockLineDraft.fromJson(e as Map<String, dynamic>),
            ),
          );
        if (purposeRaw != null) {
          _purpose = IssuePurpose.values.firstWhere(
            (p) => p.value == purposeRaw,
            orElse: () => IssuePurpose.sale,
          );
        }
        _selectedReasonCode = draft['reasonCode'] as String?;
        _noteController.text = draft['note'] as String? ?? '';
      });
    } catch (_) {}
  }

  Future<void> _saveDraft() async {
    try {
      await ref.read(draftRepositoryProvider).saveDraft(_draftKey, {
        'lines': _lines.map((l) => l.toJson()).toList(),
        'purpose': _purpose.value,
        'reasonCode': _selectedReasonCode,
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

  Future<void> _loadReasons() async {
    try {
      final settings = await ref.read(itemsRepositoryProvider).getSettings();
      if (mounted) {
        setState(() => _reasons = settings.reasonCodes);
      }
    } catch (_) {
      // Fallback reason code when settings cannot be loaded.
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

  Future<void> _confirmIssue() async {
    final location = ref.read(authControllerProvider).selectedLocation;
    if (location == null || _lines.isEmpty) return;

    final undo = ref.read(undoSendServiceProvider);
    const scope = 'stock_out';
    if (undo.hasNoResponseFailureFor(scope)) {
      await undo.retryLastFailed();
      return;
    }

    if (_purpose == IssuePurpose.other &&
        (_selectedReasonCode == null || _selectedReasonCode!.isEmpty)) {
      setState(() {
        _errorMessage = 'Select a reason code when purpose is OTHER.';
        _canRetry = false;
      });
      return;
    }

    final snapshotLines = _lines.map((l) => l.toInput()).toList();
    final purpose = _purpose;
    final reasonCode = _selectedReasonCode;
    final note = _noteController.text;
    final fingerprint = jsonEncode({
      'locationId': location.id,
      'purpose': purpose.value,
      'reasonCode': reasonCode,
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
            label: 'issue (${_lines.length} items)',
            scope: scope,
            bodyFingerprint: fingerprint,
            idempotencyKey: idempotencyKey,
            onCommit: (key) =>
                ref.read(stockOutRepositoryProvider).postStockOut(
                      locationId: location.id,
                      lines: snapshotLines,
                      purpose: purpose,
                      reasonCode: reasonCode,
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
                    : 'Failed to issue stock.';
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
        appBar: AppBar(title: const Text('Issue Stock')),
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
                              child: CircularProgressIndicator(strokeWidth: 2),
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
                icon: Icons.outbox_rounded,
                title: 'No items selected',
                subtitle: 'Enter a SKU or barcode above to issue stock.',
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
                        Row(
                          children: [
                            BinChip(code: line.sku),
                            if (line.available != null) ...[
                              const SizedBox(width: AppSpace.sm),
                              Text(
                                'Avail: ${line.available}',
                                style: AppText.bodySm
                                    .copyWith(color: tokens.textSecondary),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: AppSpace.md),
                        Align(
                          alignment: Alignment.centerRight,
                          child: QtyStepper(
                            value: line.qty,
                            min: 1,
                            unitSymbol: line.unitSymbol,
                            onChanged: (v) => setState(() => line.qty = v),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            const SizedBox(height: AppSpace.lg),
            Text(
              'Purpose',
              style: AppText.label.copyWith(color: tokens.textSecondary),
            ),
            const SizedBox(height: AppSpace.sm),
            Wrap(
              spacing: AppSpace.sm,
              runSpacing: AppSpace.sm,
              children: IssuePurpose.values.map((p) {
                final selected = _purpose == p;
                return ChoiceChip(
                  label: Text(p.value),
                  selected: selected,
                  onSelected: (_) {
                    AppTheme.hapticTap();
                    setState(() => _purpose = p);
                  },
                );
              }).toList(),
            ),
            if (_purpose == IssuePurpose.other || _reasons.isNotEmpty) ...[
              const SizedBox(height: AppSpace.lg),
              Text(
                _purpose == IssuePurpose.other
                    ? 'Reason (required)'
                    : 'Reason (optional)',
                style: AppText.label.copyWith(color: tokens.textSecondary),
              ),
              const SizedBox(height: AppSpace.sm),
              if (_reasons.isEmpty)
                ChoiceChip(
                  label: const Text('OTHER_ISSUE'),
                  selected: _selectedReasonCode == 'OTHER_ISSUE',
                  onSelected: (sel) => setState(
                    () => _selectedReasonCode = sel ? 'OTHER_ISSUE' : null,
                  ),
                )
              else
                Wrap(
                  spacing: AppSpace.sm,
                  runSpacing: AppSpace.sm,
                  children: _reasons.map((r) {
                    final selected = _selectedReasonCode == r.code;
                    return ChoiceChip(
                      label: Text(r.label),
                      selected: selected,
                      onSelected: (sel) {
                        AppTheme.hapticTap();
                        setState(
                          () => _selectedReasonCode = sel ? r.code : null,
                        );
                      },
                    );
                  }).toList(),
                ),
            ],
            const SizedBox(height: AppSpace.lg),
            AppTextField(
              controller: _noteController,
              label: 'Note (optional)',
              hint: 'Dispatched to counter',
            ),
            const SizedBox(height: AppSpace.xl),
            ListenableBuilder(
              listenable: ref.watch(undoSendServiceProvider),
              builder: (context, _) {
                final undo = ref.read(undoSendServiceProvider);
                final busy = undo.hasPending || undo.isSending;
                return PillButton(
                  label: 'Confirm Issue',
                  isLoading: undo.isSending,
                  onPressed: isOffline || _lines.isEmpty || busy
                      ? null
                      : _confirmIssue,
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
