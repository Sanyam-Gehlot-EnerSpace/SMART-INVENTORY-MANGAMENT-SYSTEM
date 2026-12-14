import 'dart:ui';

import 'package:flutter/material.dart';

import '../../core/theme/app_tokens.dart';

class GlassCard extends StatelessWidget {
  const GlassCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(AppSpace.xl),
    this.enableBlur = false,
  });

  final Widget child;
  final EdgeInsets padding;
  final bool enableBlur;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final box = Container(
      padding: padding,
      decoration: BoxDecoration(
        color: tokens.card.withValues(alpha: enableBlur ? 0.85 : 0.94),
        borderRadius: BorderRadius.circular(AppRadius.card),
        border: Border.all(color: tokens.cardBorder, width: 1),
        boxShadow: AppShadow.card,
      ),
      child: child,
    );

    if (!enableBlur) {
      return box;
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(AppRadius.card),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
        child: box,
      ),
    );
  }
}
