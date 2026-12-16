import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/master_data.dart';
import '../../../core/network/api_exception.dart';
import '../../../core/network/connectivity_provider.dart';
import '../../../core/storage/draft_repository.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../home/presentation/home_controller.dart';
import '../../items/domain/item.dart';
import '../../items/presentation/inventory_controller.dart';
import '../data/photo_picker_service.dart';
import '../data/requests_repository.dart';
import '../domain/inventory_request.dart';

class RequestFormScreen extends ConsumerStatefulWidget {
  const RequestFormScreen({
    super.key,
    this.requestId,
    this.initialType,
    this.initialSku,
    this.initialBarcode,
  });

  final String? requestId;
  final String? initialType;
  final String? initialSku;
  final String? initialBarcode;

  @override
  ConsumerState<RequestFormScreen> createState() => _RequestFormScreenState();
}

class _RequestFormScreenState extends ConsumerState<RequestFormScreen> {
  static const _types = [
    'DAMAGE',
    'EXPIRED',
    'ADJUSTMENT',
    'WRITE_OFF',
    'NEW_ITEM',
  ];

  final _skuController = TextEditingController();
  final _noteController = TextEditingController();
  final _newNameController = TextEditingController();
  final _newBarcodeController = TextEditingController();

  late String _type;
  Item? _item;
  String? _existingItemId;
  num _qty = 1;
  bool _isPositiveAdjustment = false;
  String? _selectedReasonCode;
  String? _newCategoryId;
  String? _newUnitId;
  final List<String> _photoUrls = [];

  List<ReasonCode> _reasons = const [];
  List<Category> _categories = const [];
  List<UnitModel> _units = const [];
  num _photoRequiredAboveQty = 0;

  bool _loadingMeta = true;
  String? _metaErrorMessage;
  bool _uploadingPhoto = false;
  bool _submitting = false;
  String? _errorMessage;
  Map<String, String> _fieldErrors = const {};
  _RequestSubmissionSnapshot? _pendingSubmission;
  bool _lastSubmitWasNoResponse = false;
  bool _lastSubmitWasServerRejection = false;

  static const _draftKey = 'request_new';

  Future<void> _restoreDraft() async {
    if (_isResubmit || widget.initialSku != null || widget.initialBarcode != null) {
      return;
    }
    try {
      final draft = await ref.read(draftRepositoryProvider).loadDraft(_draftKey);
      if (!mounted || draft == null) return;
      setState(() {
        if (draft['type'] is String && _types.contains(draft['type'])) {
          _type = draft['type'] as String;
        }
        _noteController.text = draft['note'] as String? ?? '';
        _selectedReasonCode = draft['reasonCode'] as String?;
        _qty = draft['qty'] as num? ?? 1;
        _newNameController.text = draft['newName'] as String? ?? '';
        _newBarcodeController.text = draft['newBarcode'] as String? ?? '';
      });
    } catch (_) {}
  }

  Future<void> _saveDraft() async {
    if (_isResubmit) return;
    try {
      await ref.read(draftRepositoryProvider).saveDraft(_draftKey, {
        'type': _type,
        'note': _noteController.text,
        'reasonCode': _selectedReasonCode,
        'qty': _qty,
        'newName': _newNameController.text,
        'newBarcode': _newBarcodeController.text,
      });
    } catch (_) {}
  }

  Future<void> _clearDraft() async {
    if (_isResubmit) return;
    try {
      await ref.read(draftRepositoryProvider).clearDraft(_draftKey);
    } catch (_) {}
  }

  bool get _isResubmit => widget.requestId != null;

  @override
  void initState() {
    super.initState();
    _type = _types.contains(widget.initialType)
        ? widget.initialType!
        : 'DAMAGE';
    if (widget.initialBarcode != null) {
      _newBarcodeController.text = widget.initialBarcode!;
    }
    if (widget.initialSku != null && widget.initialSku!.isNotEmpty) {
      _skuController.text = widget.initialSku!;
      Future.microtask(() => _lookupItem(widget.initialSku!));
    }
    Future.microtask(_loadInitialData);
    Future.microtask(_restoreDraft);
  }

  @override
  void dispose() {
    _skuController.dispose();
    _noteController.dispose();
    _newNameController.dispose();
    _newBarcodeController.dispose();
    super.dispose();
  }

  Future<void> _loadInitialData() async {
    if (mounted) {
      setState(() {
        _loadingMeta = true;
        _metaErrorMessage = null;
      });
    }
    try {
      final itemsRepo = ref.read(itemsRepositoryProvider);
      final reqRepo = ref.read(requestsRepositoryProvider);
      final results = await Future.wait([
        itemsRepo.getSettings(),
        itemsRepo.listCategories(),
        reqRepo.listUnits(),
      ]);

      final settings = results[0] as AppSettings;
      final cats = results[1] as List<Category>;
      final units = results[2] as List<UnitModel>;

      if (_isResubmit) {
        final existing = await reqRepo.getRequest(widget.requestId!);
        Item? loadedItem;
        if (existing.itemId != null && existing.type != 'NEW_ITEM') {
          try {
            loadedItem = await itemsRepo.getItem(existing.itemId!);
          } catch (_) {}
        }
        if (!mounted) return;
        setState(() {
          _type = existing.type;
          _existingItemId = existing.itemId;
          if (loadedItem != null) {
            _item = loadedItem;
            _skuController.text = loadedItem.sku;
          }
          _selectedReasonCode = existing.reasonCode;
          _noteController.text = existing.note ?? '';
          _photoUrls
            ..clear()
            ..addAll(existing.photoUrls);
          if (existing.qtyDelta != null) {
            _isPositiveAdjustment = existing.qtyDelta! > 0;
            _qty = existing.qtyDelta!.abs();
          }
          if (existing.newItem != null) {
            _newNameController.text = existing.newItem!.name;
            _newCategoryId = existing.newItem!.categoryId;
            _newUnitId = existing.newItem!.unitId;
            _newBarcodeController.text = existing.newItem!.barcode ?? '';
          }
        });
      }

      if (mounted) {
        setState(() {
          _reasons = settings.reasonCodes;
          _photoRequiredAboveQty = settings.photoRequiredAboveQty;
          _categories = cats;
          _units = units;
          _loadingMeta = false;
        });
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _loadingMeta = false;
          _metaErrorMessage = e.friendlyMessage;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _loadingMeta = false;
          _metaErrorMessage = 'Unable to load request form details.';
        });
      }
    }
  }

  Future<void> _lookupItem(String raw) async {
    final code = raw.trim();
    if (code.isEmpty) return;
    setState(() => _errorMessage = null);
    try {
      final res = await ref.read(itemsRepositoryProvider).lookupByCode(code);
      if (mounted) {
        setState(() => _item = res.item);
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _errorMessage = e.friendlyMessage);
    }
  }

  Future<void> _attachPhoto({required bool fromCamera}) async {
    String? path;
    try {
      path = await ref
          .read(photoPickerServiceProvider)
          .pickImagePath(fromCamera: fromCamera);
    } on FormatException catch (e) {
      if (mounted) setState(() => _errorMessage = e.message);
      return;
    } catch (_) {
      if (mounted) setState(() => _errorMessage = 'Unable to pick image.');
      return;
    }
    if (path == null || path.isEmpty) return;

    setState(() {
      _uploadingPhoto = true;
      _errorMessage = null;
    });
    try {
      final url = await ref.read(requestsRepositoryProvider).uploadPhoto(path);
      if (mounted) {
        setState(() => _photoUrls.add(url));
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _errorMessage = e.friendlyMessage);
    } finally {
      if (mounted) setState(() => _uploadingPhoto = false);
    }
  }

  Future<void> _submit() async {
    if (_submitting) return;
    if (_lastSubmitWasNoResponse && _pendingSubmission != null) {
      await _executeSubmission(_pendingSubmission!);
      return;
    }

    final location = ref.read(authControllerProvider).selectedLocation;
    if (location == null) return;

    if (_type == 'NEW_ITEM') {
      if (_newNameController.text.trim().isEmpty ||
          _newCategoryId == null ||
          _newUnitId == null) {
        setState(() {
          _errorMessage = 'Enter item name, category, and unit.';
        });
        return;
      }
    } else {
      if (_item == null && _existingItemId == null) {
        setState(() => _errorMessage = 'Select an item by SKU or barcode.');
        return;
      }
      if (_qty > _photoRequiredAboveQty && _photoUrls.isEmpty) {
        setState(() {
          _errorMessage =
              'Photo evidence is required for quantities above $_photoRequiredAboveQty.';
        });
        return;
      }
    }

    // R2: DAMAGE, EXPIRED, and WRITE_OFF take positive qtyDelta; ADJUSTMENT is signed.
    final num? requestQtyDelta = switch (_type) {
      'NEW_ITEM' => null,
      'ADJUSTMENT' => _isPositiveAdjustment ? _qty : -_qty,
      _ => _qty,
    };

    final user = ref.read(authControllerProvider).user;
    final directAdjust = !_isResubmit &&
        _type == 'ADJUSTMENT' &&
        (user?.permissions.approveSmallAdjustments ?? false) &&
        _qty <= (user?.permissions.approvalLimitQty ?? 0);

    if (directAdjust && (_selectedReasonCode == null || _item == null)) {
      setState(() => _errorMessage = 'Select a reason code and item.');
      return;
    }

    final resolvedItemId =
        _type == 'NEW_ITEM' ? null : (_item?.id ?? _existingItemId);
    final newItem = _type == 'NEW_ITEM'
        ? NewItemDraft(
            name: _newNameController.text.trim(),
            categoryId: _newCategoryId!,
            unitId: _newUnitId!,
            barcode: _newBarcodeController.text.trim(),
          )
        : null;
    final bodySignature = jsonEncode({
      'isResubmit': _isResubmit,
      'requestId': widget.requestId,
      'directAdjust': directAdjust,
      'type': _type,
      'locationId': location.id,
      'itemId': directAdjust ? _item!.id : resolvedItemId,
      'qtyDelta': requestQtyDelta,
      'reasonCode': _selectedReasonCode,
      'note': _noteController.text,
      'photoUrls': _photoUrls,
      if (newItem != null)
        'newItem': {
          'name': newItem.name,
          'categoryId': newItem.categoryId,
          'unitId': newItem.unitId,
          'barcode': newItem.barcode,
        },
    });

    final reuseSameKey = _pendingSubmission != null &&
        _lastSubmitWasServerRejection &&
        _pendingSubmission!.bodySignature == bodySignature;
    final key = reuseSameKey
        ? _pendingSubmission!.idempotencyKey
        : ref.read(dioClientProvider).newIdempotencyKey();

    final submission = _RequestSubmissionSnapshot(
      idempotencyKey: key,
      bodySignature: bodySignature,
      isResubmit: _isResubmit,
      requestId: widget.requestId,
      type: _type,
      locationId: location.id,
      itemId: directAdjust ? _item!.id : resolvedItemId,
      qtyDelta: requestQtyDelta,
      reasonCode: _selectedReasonCode,
      note: _noteController.text,
      photoUrls: List<String>.unmodifiable(_photoUrls),
      newItem: newItem,
      directAdjust: directAdjust,
    );
    _pendingSubmission = submission;
    await _executeSubmission(submission);
  }

  Future<void> _executeSubmission(_RequestSubmissionSnapshot submission) async {
    setState(() {
      _submitting = true;
      _errorMessage = null;
      _fieldErrors = const {};
    });

    try {
      final repo = ref.read(requestsRepositoryProvider);
      if (submission.isResubmit) {
        await repo.resubmitRequest(
          submission.requestId!,
          type: submission.type,
          locationId: submission.locationId,
          itemId: submission.itemId,
          qtyDelta: submission.qtyDelta,
          reasonCode: submission.reasonCode,
          note: submission.note,
          photoUrls: submission.photoUrls,
          newItem: submission.newItem,
        );
      } else if (submission.directAdjust) {
        await repo.postDirectAdjustment(
          locationId: submission.locationId,
          itemId: submission.itemId!,
          qtyDelta: submission.qtyDelta!,
          reasonCode: submission.reasonCode!,
          note: submission.note,
          idempotencyKey: submission.idempotencyKey,
        );
      } else {
        await repo.createRequest(
          type: submission.type,
          locationId: submission.locationId,
          itemId: submission.itemId,
          qtyDelta: submission.qtyDelta,
          reasonCode: submission.reasonCode,
          note: submission.note,
          photoUrls: submission.photoUrls,
          newItem: submission.newItem,
          idempotencyKey: submission.idempotencyKey,
        );
      }

      _pendingSubmission = null;
      _lastSubmitWasNoResponse = false;
      _lastSubmitWasServerRejection = false;
      await _clearDraft();
      ref.invalidate(myRequestsProvider);
      ref.invalidate(homeControllerProvider);
      ref.invalidate(inventoryStockProvider);
      if (!mounted) return;
      AppTheme.hapticSuccess();
      if (!mounted) return;
      Navigator.of(context).maybePop();
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _lastSubmitWasNoResponse = e.isNoResponse;
          _lastSubmitWasServerRejection = e.isServerRejection;
          _fieldErrors = e.fieldErrors;
          _errorMessage = e.isNoResponse
              ? '${e.friendlyMessage} Retry sends the exact same request safely.'
              : e.friendlyMessage;
        });
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final isOffline = ref.watch(isOfflineProvider);

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(
          title: Text(_isResubmit ? 'Resubmit Request' : 'New Request'),
        ),
        body: _loadingMeta
            ? Padding(
                padding: AppTheme.pagePadding(context),
                child: const AppSkeleton(count: 3, height: 80),
              )
            : _metaErrorMessage != null
                ? Padding(
                    padding: AppTheme.pagePadding(context),
                    child: AppErrorState(
                      message: _metaErrorMessage!,
                      onRetry: _loadInitialData,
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
                        borderRadius: BorderRadius.circular(AppRadius.inner),
                      ),
                      child: Text(
                        _errorMessage!,
                        style: AppText.bodySm.copyWith(
                          color: AppColors.critical,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpace.md),
                  ],
                  if (!_isResubmit) ...[
                    Wrap(
                      spacing: AppSpace.sm,
                      runSpacing: AppSpace.sm,
                      children: _types.map((t) {
                        return ChoiceChip(
                          label: Text(t),
                          selected: _type == t,
                          onSelected: (_) {
                            AppTheme.hapticTap();
                            setState(() => _type = t);
                            _saveDraft();
                          },
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: AppSpace.lg),
                  ],
                  if (_type == 'NEW_ITEM') ...[
                    GlassCard(
                      child: Column(
                        children: [
                          AppTextField(
                            controller: _newNameController,
                            label: 'Item name',
                            hint: 'Heavy Duty Gloves',
                            errorText: _fieldErrors['newItem.name'],
                          ),
                          const SizedBox(height: AppSpace.md),
                          DropdownButtonFormField<String>(
                            initialValue: _newCategoryId,
                            isExpanded: true,
                            decoration: InputDecoration(
                              labelText: 'Category',
                              errorText: _fieldErrors['newItem.categoryId'],
                            ),
                            items: _categories
                                .map(
                                  (c) => DropdownMenuItem(
                                    value: c.id,
                                    child: Text(
                                      c.name,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                )
                                .toList(),
                            onChanged: (v) =>
                                setState(() => _newCategoryId = v),
                          ),
                          const SizedBox(height: AppSpace.md),
                          DropdownButtonFormField<String>(
                            initialValue: _newUnitId,
                            isExpanded: true,
                            decoration: InputDecoration(
                              labelText: 'Unit',
                              errorText: _fieldErrors['newItem.unitId'],
                            ),
                            items: _units
                                .map(
                                  (u) => DropdownMenuItem(
                                    value: u.id,
                                    child: Text(
                                      '${u.name} (${u.symbol})',
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                )
                                .toList(),
                            onChanged: (v) => setState(() => _newUnitId = v),
                          ),
                          const SizedBox(height: AppSpace.md),
                          AppTextField(
                            controller: _newBarcodeController,
                            label: 'Barcode (optional)',
                            hint: '8901234567899',
                            errorText: _fieldErrors['newItem.barcode'] ??
                                _fieldErrors['barcode'],
                          ),
                        ],
                      ),
                    ),
                  ] else ...[
                    GlassCard(
                      padding: const EdgeInsets.all(AppSpace.lg),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          CodeLookupBar(
                            controller: _skuController,
                            actionLabel: 'Find',
                            wrapInCard: false,
                            onSubmit: _lookupItem,
                          ),
                          if (_item != null) ...[
                            const SizedBox(height: AppSpace.md),
                            Text(
                              _item!.name,
                              style: AppText.h2
                                  .copyWith(color: tokens.textPrimary),
                            ),
                            const SizedBox(height: AppSpace.xs),
                            BinChip(code: _item!.sku),
                          ],
                          const SizedBox(height: AppSpace.lg),
                          if (_type == 'ADJUSTMENT') ...[
                            Wrap(
                              spacing: AppSpace.sm,
                              runSpacing: AppSpace.sm,
                              children: [
                                ChoiceChip(
                                  label: const Text('Decrease (-)'),
                                  selected: !_isPositiveAdjustment,
                                  onSelected: (_) => setState(
                                    () => _isPositiveAdjustment = false,
                                  ),
                                ),
                                ChoiceChip(
                                  label: const Text('Increase (+)'),
                                  selected: _isPositiveAdjustment,
                                  onSelected: (_) => setState(
                                    () => _isPositiveAdjustment = true,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: AppSpace.md),
                          ],
                          SizedBox(
                            width: double.infinity,
                            child: Wrap(
                              spacing: AppSpace.md,
                              runSpacing: AppSpace.sm,
                              alignment: WrapAlignment.spaceBetween,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                Text(
                                  'Quantity',
                                  style: AppText.body
                                      .copyWith(color: tokens.textPrimary),
                                ),
                                QtyStepper(
                                  value: _qty,
                                  min: 1,
                                  onChanged: (v) => setState(() => _qty = v),
                                ),
                              ],
                            ),
                          ),
                          if (_fieldErrors['qtyDelta'] != null) ...[
                            const SizedBox(height: AppSpace.xs),
                            Text(
                              _fieldErrors['qtyDelta']!,
                              style: AppText.bodySm.copyWith(
                                color: AppColors.critical,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (_reasons.isNotEmpty) ...[
                      const SizedBox(height: AppSpace.lg),
                      Text(
                        'Reason Code',
                        style:
                            AppText.label.copyWith(color: tokens.textSecondary),
                      ),
                      const SizedBox(height: AppSpace.sm),
                      Wrap(
                        spacing: AppSpace.sm,
                        runSpacing: AppSpace.sm,
                        children: _reasons.map((r) {
                          return ChoiceChip(
                            label: Text(r.label),
                            selected: _selectedReasonCode == r.code,
                            onSelected: (sel) => setState(
                              () => _selectedReasonCode = sel ? r.code : null,
                            ),
                          );
                        }).toList(),
                      ),
                    ],
                  ],
                  const SizedBox(height: AppSpace.lg),
                  GlassCard(
                    padding: const EdgeInsets.all(AppSpace.lg),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Photos (${_photoUrls.length})',
                          style: AppText.body.copyWith(
                            fontWeight: FontWeight.w600,
                            color: tokens.textPrimary,
                          ),
                        ),
                        const SizedBox(height: AppSpace.sm),
                        Builder(
                          builder: (context) {
                            final textScale =
                                MediaQuery.textScalerOf(context).scale(14) / 14;
                            final stackPhotos =
                                MediaQuery.sizeOf(context).width < 360 &&
                                    textScale > 1.4;
                            final cameraBtn = PillButton(
                              label: 'Camera',
                              icon: Icons.camera_alt_outlined,
                              variant: PillButtonVariant.secondary,
                              showArrow: false,
                              isLoading: _uploadingPhoto,
                              height: AppTheme.minTouchTarget,
                              onPressed: _uploadingPhoto
                                  ? null
                                  : () => _attachPhoto(fromCamera: true),
                            );
                            final galleryBtn = PillButton(
                              label: 'Gallery',
                              icon: Icons.photo_library_outlined,
                              variant: PillButtonVariant.secondary,
                              showArrow: false,
                              isLoading: _uploadingPhoto,
                              height: AppTheme.minTouchTarget,
                              onPressed: _uploadingPhoto
                                  ? null
                                  : () => _attachPhoto(fromCamera: false),
                            );
                            if (stackPhotos) {
                              return Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  cameraBtn,
                                  const SizedBox(height: AppSpace.sm),
                                  galleryBtn,
                                ],
                              );
                            }
                            return Row(
                              children: [
                                Expanded(child: cameraBtn),
                                const SizedBox(width: AppSpace.sm),
                                Expanded(child: galleryBtn),
                              ],
                            );
                          },
                        ),
                        if (_photoUrls.isNotEmpty) ...[
                          const SizedBox(height: AppSpace.sm),
                          Wrap(
                            spacing: AppSpace.sm,
                            runSpacing: AppSpace.xs,
                            children: _photoUrls
                                .map((url) => BinChip(code: url.split('/').last))
                                .toList(),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpace.lg),
                  AppTextField(
                    controller: _noteController,
                    label: 'Note',
                    hint: 'Describe the issue or count difference',
                    errorText: _fieldErrors['note'],
                  ),
                  const SizedBox(height: AppSpace.xl),
                  PillButton(
                    label: _isResubmit ? 'Resubmit Request' : 'Submit Request',
                    isLoading: _submitting,
                    onPressed: isOffline ? null : _submit,
                  ),
                ],
              ),
      ),
    );
  }
}

class _RequestSubmissionSnapshot {
  const _RequestSubmissionSnapshot({
    required this.idempotencyKey,
    required this.bodySignature,
    required this.isResubmit,
    required this.requestId,
    required this.type,
    required this.locationId,
    required this.itemId,
    required this.qtyDelta,
    required this.reasonCode,
    required this.note,
    required this.photoUrls,
    required this.newItem,
    required this.directAdjust,
  });

  final String idempotencyKey;
  final String bodySignature;
  final bool isResubmit;
  final String? requestId;
  final String type;
  final String locationId;
  final String? itemId;
  final num? qtyDelta;
  final String? reasonCode;
  final String note;
  final List<String> photoUrls;
  final NewItemDraft? newItem;
  final bool directAdjust;
}
