import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_tokens.dart';

enum ScanFrameState { idle, success, notFound }

class ScanOverlay extends StatelessWidget {
  const ScanOverlay({
    super.key,
    this.frameState = ScanFrameState.idle,
  });

  final ScanFrameState frameState;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final color = switch (frameState) {
      ScanFrameState.idle => tokens.brand,
      ScanFrameState.success => AppColors.healthy,
      ScanFrameState.notFound => AppColors.warning,
    };

    return Semantics(
      label: 'Barcode scan frame',
      child: IgnorePointer(
        child: Center(
          child: Container(
            width: 240,
            height: 240,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(28),
              border: Border.all(color: color, width: 3),
              color: color.withValues(alpha: 0.08),
            ),
          ),
        ),
      ),
    );
  }
}
