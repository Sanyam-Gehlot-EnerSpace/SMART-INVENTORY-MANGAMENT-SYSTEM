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
import '../../items/presentation/inventory_controller.dart';
import '../../items/presentation/item_sheet.dart';
import '../data/camera_permission_service.dart';
import '../domain/scan_deduplicator.dart';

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
  bool _isLookingUp = false;
  bool _torchOn = false;
  String? _notFoundCode;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _checkCameraPermission();
  }

  @override
  void dispose() {
    _manualController.dispose();
    _scannerController?.dispose();
    super.dispose();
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

  Future<void> _onBarcodeDetect(BarcodeCapture capture) async {
    final code = capture.barcodes
        .map((b) => b.rawValue)
        .whereType<String>()
        .firstOrNull;
    if (code == null) return;
    if (!_dedup.shouldAccept(code, isBusy: _isLookingUp)) return;
    await _lookupCode(code);
  }

  Future<void> _lookupCode(String rawCode) async {
    final code = rawCode.trim();
    if (code.isEmpty || _isLookingUp) return;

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
                    BoxConstraints(maxHeight: keyboardOpen ? 360 : 240),
                child: SingleChildScrollView(
                child: GlassCard(
                  padding: const EdgeInsets.all(AppSpace.lg),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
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
