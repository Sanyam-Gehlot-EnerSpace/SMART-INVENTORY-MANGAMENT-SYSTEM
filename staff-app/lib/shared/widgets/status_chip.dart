import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_text.dart';
import '../../core/theme/app_tokens.dart';

enum StatusTone { healthy, warning, critical, info, neutral }

class StatusChip extends StatelessWidget {
  const StatusChip({
    super.key,
    required this.label,
    required this.tone,
  });

  final String label;
  final StatusTone tone;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final (Color bg, Color fg) = switch (tone) {
      StatusTone.healthy => (AppColors.healthyBg, const Color(0xFF147A4B)),
      StatusTone.warning => (AppColors.warningBg, const Color(0xFFA85908)),
      StatusTone.critical => (AppColors.criticalBg, const Color(0xFFB51E4D)),
      StatusTone.info => (AppColors.brand100, AppColors.brand500),
      StatusTone.neutral => (tokens.muted, tokens.textSecondary),
    };

    return Container(
      constraints: const BoxConstraints(minHeight: 24),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: fg, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: AppText.label.copyWith(color: fg),
            ),
          ),
        ],
      ),
    );
  }
}
