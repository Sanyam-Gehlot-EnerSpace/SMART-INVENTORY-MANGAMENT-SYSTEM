import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import '../../items/domain/stock_level.dart';
import '../../items/presentation/inventory_controller.dart';
import '../../items/presentation/item_sheet.dart';
import '../data/camera_permission_service.dart';
import '../data/recent_scans_repository.dart';
import '../domain/scan_deduplicator.dart';

enum ScanMode { single, continuous }

final cameraPermissionServiceProvider =
    Provider<CameraPermissionService>((ref) {
  return DeviceCameraPermissionService();
});

class ScanScreen extends ConsumerStatefulWidget {
  const ScanScreen({super.key});

  @override
  ConsumerState<ScanScreen> createState() => _ScanScreenState();
}

class _ScanScreenState extends ConsumerState<ScanScreen> {
  final _manualController = TextEditingController();
  final _dedup = ScanDeduplicator();
  MobileScannerController? _scannerController;

  CameraPermissionState _permissionState = CameraPermissionState.unknown;
  ScanFrameState _frameState = ScanFrameState.idle;
  ScanMode _mode = ScanMode.single;
  bool _isLookingUp = false;
  bool _torchOn = false;
  String? _notFoundCode;
  String? _errorMessage;
  List<RecentScanEntry> _recentScans = const [];
  ItemLookupResult? _lastContinuousLookup;
  int _continuousCount = 0;
  Timer? _frameResetTimer;

  @override
  void initState() {
    super.initState();
    _checkCameraPermission();
    _loadRecentScans();
  }

  @override
  void dispose() {
    _frameResetTimer?.cancel();
    _manualController.dispose();
    _scannerController?.dispose();
    super.dispose();
  }

  Future<void> _loadRecentScans() async {
    try {
      final scans = await ref.read(recentScansRepositoryProvider).listRecent();
      if (!mounted) return;
      setState(() => _recentScans = scans);
    } catch (_) {
      // Ignore storage initialization failures in headless widget tests.
    }
  }

  Future<void> _checkCameraPermission() async {
    final status =
        await ref.read(cameraPermissionServiceProvider).checkStatus();
    if (!mounted) return;
    setState(() {
      _permissionState = status;
      if (status == CameraPermissionState.granted) {
        _scannerController ??= MobileScannerController();
      }
    });
  }

  Future<void> _requestCameraPermission() async {
    final status =
        await ref.read(cameraPermissionServiceProvider).requestPermission();
    if (!mounted) return;
    setState(() {
      _permissionState = status;
      if (status == CameraPermissionState.granted) {
        _scannerController ??= MobileScannerController();
      }
    });
  }

  Future<void> _recordAndReloadScan(
    ItemLookupResult lookup, {
    required String scannedCode,
  }) async {
    try {
      final repo = ref.read(recentScansRepositoryProvider);
      await repo.recordScan(lookup, scannedCode: scannedCode);
      final scans = await repo.listRecent();
      if (mounted) {
        setState(() => _recentScans = scans);
      }
    } catch (_) {
      // Non-fatal if local history table is unavailable.
    }
  }

  Future<void> _onBarcodeDetect(BarcodeCapture capture) async {
    final code = capture.barcodes
        .map((b) => b.rawValue)
        .whereType<String>()
        .firstOrNull;
    if (code == null) return;
    if (!_dedup.shouldAccept(code, isBusy: _isLookingUp)) return;
    await _lookupCode(code);
  }

  Future<void> _lookupCode(
    String rawCode, {
    bool openSheetOnSuccess = false,
  }) async {
    final code = rawCode.trim();
    if (code.isEmpty || _isLookingUp) return;

    _frameResetTimer?.cancel();
    setState(() {
      _isLookingUp = true;
      _notFoundCode = null;
      _errorMessage = null;
      _frameState = ScanFrameState.idle;
    });

    try {
      final result =
          await ref.read(itemsRepositoryProvider).lookupByCode(code);
      if (!mounted) return;
      HapticFeedback.mediumImpact();
      await _recordAndReloadScan(result, scannedCode: code);
      if (!mounted) return;
      if (_mode == ScanMode.continuous && !openSheetOnSuccess) {
        _manualController.clear();
        setState(() {
          _isLookingUp = false;
          _frameState = ScanFrameState.success;
          _lastContinuousLookup = result;
          _continuousCount += 1;
        });
        _frameResetTimer = Timer(const Duration(milliseconds: 900), () {
          if (mounted) {
            setState(() => _frameState = ScanFrameState.idle);
          }
        });
        return;
      }

      setState(() {
        _isLookingUp = false;
        _frameState = ScanFrameState.success;
      });
      await showItemDetailSheet(context, lookup: result);
      if (mounted) {
        setState(() => _frameState = ScanFrameState.idle);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      HapticFeedback.heavyImpact();
      setState(() {
        _isLookingUp = false;
        _frameState = ScanFrameState.notFound;
        if (e.statusCode == 404 || e.code == 'NOT_FOUND') {
          _notFoundCode = code;
        } else {
          _errorMessage = e.friendlyMessage;
        }
      });
    }
  }

  Future<void> _openManualDialog() async {
    final controller = TextEditingController(text: _manualController.text);
    final submitted = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        final tokens = ctx.tokens;
        return Padding(
          padding: EdgeInsets.only(
            bottom: MediaQuery.of(ctx).viewInsets.bottom,
          ),
          child: Container(
            margin: const EdgeInsets.all(AppSpace.lg),
            padding: const EdgeInsets.all(AppSpace.xl),
            decoration: BoxDecoration(
              color: tokens.cardRaised,
              borderRadius: BorderRadius.circular(AppRadius.card),
              boxShadow: AppShadow.float,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Enter Barcode or SKU',
                  style: AppText.h2.copyWith(color: tokens.textPrimary),
                ),
                const SizedBox(height: AppSpace.md),
                AppTextField(
                  controller: controller,
                  label: 'Barcode or SKU',
                  hint: '8901234567890 or SKU-001',
                  prefixIcon: Icons.qr_code_rounded,
                  textInputAction: TextInputAction.search,
                  onFieldSubmitted: (v) => Navigator.of(ctx).pop(v),
                ),
                const SizedBox(height: AppSpace.lg),
                PillButton(
                  label: 'Lookup Item',
                  onPressed: () => Navigator.of(ctx).pop(controller.text),
                ),
              ],
            ),
          ),
        );
      },
    );
    controller.dispose();
    if (submitted != null && submitted.trim().isNotEmpty) {
      _manualController.text = submitted.trim();
      await _lookupCode(submitted);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Scan'),
        actions: [
          if (_permissionState == CameraPermissionState.granted &&
              _scannerController != null)
            IconButton(
              tooltip: _torchOn ? 'Turn off flash' : 'Turn on flash',
              icon: Icon(
                _torchOn ? Icons.flash_on_rounded : Icons.flash_off_rounded,
              ),
              onPressed: () async {
                await _scannerController?.toggleTorch();
                if (mounted) {
                  setState(() => _torchOn = !_torchOn);
                }
              },
            ),
          IconButton(
            tooltip: 'Enter code manually',
            icon: const Icon(Icons.keyboard_rounded),
            onPressed: _openManualDialog,
          ),
        ],
      ),
      body: Padding(
        padding: EdgeInsets.fromLTRB(
          AppSpace.xl,
          AppSpace.sm,
          AppSpace.xl,
          keyboardOpen ? AppSpace.md : 104,
        ),
        child: Column(
          children: [
            if (!keyboardOpen) ...[
              Expanded(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(AppRadius.card),
                  child: _buildCameraArea(tokens),
                ),
              ),
              const SizedBox(height: AppSpace.md),
            ],
            Flexible(
              child: ConstrainedBox(
                constraints:
                    BoxConstraints(maxHeight: keyboardOpen ? 380 : 290),
                child: SingleChildScrollView(
                child: GlassCard(
                  padding: const EdgeInsets.all(AppSpace.lg),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: _ScanModeToggle(
                              mode: _mode,
                              onChanged: (next) {
                                setState(() {
                                  _mode = next;
                                  if (next == ScanMode.single) {
                                    _lastContinuousLookup = null;
                                    _continuousCount = 0;
                                  }
                                });
                              },
                            ),
                          ),
                          if (_mode == ScanMode.continuous &&
                              _continuousCount > 0) ...[
                            const SizedBox(width: AppSpace.sm),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpace.md,
                                vertical: AppSpace.xs,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.healthyBg,
                                borderRadius:
                                    BorderRadius.circular(AppRadius.pill),
                              ),
                              child: Text(
                                '$_continuousCount scanned',
                                style: AppText.label.copyWith(
                                  color: AppColors.healthy,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                      const SizedBox(height: AppSpace.md),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _manualController,
                              textInputAction: TextInputAction.search,
                              onSubmitted: _lookupCode,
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
                              onPressed: _isLookingUp
                                  ? null
                                  : () => _lookupCode(_manualController.text),
                              child: _isLookingUp
                                  ? const SizedBox(
                                      width: 18,
                                      height: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : const Text('Lookup'),
                            ),
                          ),
                        ],
                      ),
                      if (_mode == ScanMode.continuous &&
                          _lastContinuousLookup != null) ...[
                        const SizedBox(height: AppSpace.md),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpace.md,
                            vertical: AppSpace.sm,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.healthyBg,
                            borderRadius:
                                BorderRadius.circular(AppRadius.inner),
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.check_circle_outline_rounded,
                                size: 18,
                                color: AppColors.healthy,
                              ),
                              const SizedBox(width: AppSpace.sm),
                              Expanded(
                                child: Text(
                                  'Scanned ${_lastContinuousLookup!.item.name}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: AppText.bodySm.copyWith(
                                    color: tokens.textPrimary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                              TextButton(
                                onPressed: () => showItemDetailSheet(
                                  context,
                                  lookup: _lastContinuousLookup!,
                                ),
                                child: const Text('Open'),
                              ),
                            ],
                          ),
                        ),
                      ],
                      if (_notFoundCode != null) ...[
                        const SizedBox(height: AppSpace.md),
                        Container(
                          padding: const EdgeInsets.all(AppSpace.md),
                          decoration: BoxDecoration(
                            color: AppColors.warningBg,
                            borderRadius:
                                BorderRadius.circular(AppRadius.inner),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(
                                'Item "$_notFoundCode" was not found.',
                                style: AppText.bodySm.copyWith(
                                  color: tokens.textPrimary,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: AppSpace.sm),
                              PillButton(
                                label: 'New Item Request',
                                variant: PillButtonVariant.secondary,
                                showArrow: false,
                                height: AppTheme.minTouchTarget,
                                onPressed: () => context.push(
                                  '/requests/new?type=NEW_ITEM&barcode=${Uri.encodeComponent(_notFoundCode!)}',
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                      if (_errorMessage != null) ...[
                        const SizedBox(height: AppSpace.md),
                        Text(
                          _errorMessage!,
                          style:
                              AppText.bodySm.copyWith(color: AppColors.critical),
                        ),
                      ],
                      if (_recentScans.isNotEmpty) ...[
                        const SizedBox(height: AppSpace.md),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Recently scanned',
                              style: AppText.label.copyWith(
                                color: tokens.textSecondary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            TextButton(
                              style: TextButton.styleFrom(
                                visualDensity: VisualDensity.compact,
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                              ),
                              onPressed: () async {
                                try {
                                  await ref
                                      .read(recentScansRepositoryProvider)
                                      .clearAll();
                                } catch (_) {}
                                if (mounted) {
                                  setState(() => _recentScans = const []);
                                }
                              },
                              child: const Text('Clear'),
                            ),
                          ],
                        ),
                        ..._recentScans.take(5).map(
                              (entry) => InkWell(
                                borderRadius:
                                    BorderRadius.circular(AppRadius.inner),
                                onTap: _isLookingUp
                                    ? null
                                    : () => _lookupCode(
                                          entry.sku,
                                          openSheetOnSuccess: true,
                                        ),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    vertical: AppSpace.xs,
                                    horizontal: AppSpace.xs,
                                  ),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              entry.itemName,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: AppText.bodySm.copyWith(
                                                color: tokens.textPrimary,
                                                fontWeight: FontWeight.w500,
                                              ),
                                            ),
                                            Text(
                                              entry.sku,
                                              style: AppText.mono.copyWith(
                                                fontSize: 11,
                                                color: tokens.textSecondary,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      Icon(
                                        Icons.chevron_right_rounded,
                                        size: 18,
                                        color: tokens.textTertiary,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                      ],
                    ],
                  ),
                ),
              ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCameraArea(AppTokens tokens) {
    if (_permissionState == CameraPermissionState.granted &&
        _scannerController != null) {
      return Stack(
        fit: StackFit.expand,
        children: [
          MobileScanner(
            controller: _scannerController!,
            onDetect: _onBarcodeDetect,
          ),
          ScanOverlay(frameState: _frameState),
        ],
      );
    }

    final isPermanent =
        _permissionState == CameraPermissionState.permanentlyDenied;
    return GlassCard(
      child: Center(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.camera_alt_outlined,
                size: 48,
                color: tokens.brand,
              ),
              const SizedBox(height: AppSpace.md),
              Text(
                isPermanent
                    ? 'Camera permission is disabled'
                    : 'Camera access for barcode scanning',
                style: AppText.h2.copyWith(color: tokens.textPrimary),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpace.xs),
              Text(
                isPermanent
                    ? 'Enable camera access in system settings or use manual entry below.'
                    : 'Point your camera at an item barcode or SKU to look up stock immediately.',
                style: AppText.bodySm.copyWith(color: tokens.textSecondary),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpace.lg),
              PillButton(
                label: isPermanent ? 'Open Settings' : 'Allow Camera',
                showArrow: false,
                height: AppTheme.minTouchTarget,
                onPressed: isPermanent
                    ? () =>
                        ref.read(cameraPermissionServiceProvider).openSettings()
                    : _requestCameraPermission,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ScanModeToggle extends StatelessWidget {
  const _ScanModeToggle({
    required this.mode,
    required this.onChanged,
  });

  final ScanMode mode;
  final ValueChanged<ScanMode> onChanged;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: tokens.muted,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _ModeChip(
            key: const Key('scan-mode-single'),
            label: 'Single',
            selected: mode == ScanMode.single,
            onTap: () => onChanged(ScanMode.single),
          ),
          _ModeChip(
            key: const Key('scan-mode-continuous'),
            label: 'Continuous',
            selected: mode == ScanMode.continuous,
            onTap: () => onChanged(ScanMode.continuous),
          ),
        ],
      ),
    );
  }
}

class _ModeChip extends StatelessWidget {
  const _ModeChip({
    super.key,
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
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpace.md,
          vertical: AppSpace.xs,
        ),
        decoration: BoxDecoration(
          color: selected ? tokens.cardRaised : Colors.transparent,
          borderRadius: BorderRadius.circular(AppRadius.pill),
        ),
        child: Text(
          label,
          style: AppText.label.copyWith(
            color: selected ? tokens.textPrimary : tokens.textSecondary,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
          ),
        ),
      ),
    );
  }
}
