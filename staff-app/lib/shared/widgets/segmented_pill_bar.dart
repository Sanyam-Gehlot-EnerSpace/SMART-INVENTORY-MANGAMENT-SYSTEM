import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';

class SegmentedPillBar extends StatelessWidget {
  const SegmentedPillBar({
    super.key,
    required this.ratio,
    required this.fillColor,
    required this.semanticLabel,
    this.segments = 10,
    this.height = 12,
  });

  final double ratio;
  final Color fillColor;
  final String semanticLabel;
  final int segments;
  final double height;

  @override
  Widget build(BuildContext context) {
    final clamped = ratio.clamp(0.0, 1.0);
    final trackColor = context.tokens.muted;

    return Semantics(
      label: semanticLabel,
      child: RepaintBoundary(
        child: SizedBox(
          height: height,
          width: double.infinity,
          child: TweenAnimationBuilder<double>(
            tween: Tween<double>(begin: clamped, end: clamped),
            duration: AppTheme.motionDuration(context, AppTheme.motionBase),
            curve: AppTheme.softEase,
            builder: (context, animatedRatio, _) {
              return CustomPaint(
                painter: _SegmentedPillBarPainter(
                  ratio: animatedRatio,
                  segments: segments,
                  fillColor: fillColor,
                  trackColor: trackColor,
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _SegmentedPillBarPainter extends CustomPainter {
  const _SegmentedPillBarPainter({
    required this.ratio,
    required this.segments,
    required this.fillColor,
    required this.trackColor,
  });

  final double ratio;
  final int segments;
  final Color fillColor;
  final Color trackColor;

  @override
  void paint(Canvas canvas, Size size) {
    if (segments <= 0) return;
    const gap = 3.0;
    final segWidth = (size.width - (gap * (segments - 1))) / segments;
    if (segWidth <= 0) return;
    final filledCount = (ratio * segments).round();

    for (var i = 0; i < segments; i++) {
      final left = i * (segWidth + gap);
      final rect = RRect.fromRectAndRadius(
        Rect.fromLTWH(left, 0, segWidth, size.height),
        const Radius.circular(999),
      );
      final paint = Paint()..color = i < filledCount ? fillColor : trackColor;
      canvas.drawRRect(rect, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _SegmentedPillBarPainter oldDelegate) {
    return oldDelegate.ratio != ratio ||
        oldDelegate.segments != segments ||
        oldDelegate.fillColor != fillColor ||
        oldDelegate.trackColor != trackColor;
  }
}
