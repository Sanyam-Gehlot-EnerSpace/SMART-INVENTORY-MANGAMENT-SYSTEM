import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_text.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';

enum ToastTone { info, success, error }

class ToastPill extends StatelessWidget {
  const ToastPill({
    super.key,
    required this.message,
    this.tone = ToastTone.info,
    this.actionLabel,
    this.onAction,
  });

  final String message;
  final ToastTone tone;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final (IconData icon, Color iconColor) = switch (tone) {
      ToastTone.info => (Icons.schedule_rounded, tokens.brandSoft),
      ToastTone.success => (Icons.check_circle_rounded, AppColors.healthy),
      ToastTone.error => (Icons.error_rounded, AppColors.critical),
    };
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpace.lg,
        vertical: AppSpace.sm,
      ),
      decoration: BoxDecoration(
        color: tokens.primaryPillBg,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        boxShadow: AppShadow.float,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 18, color: iconColor),
          const SizedBox(width: AppSpace.sm),
          Flexible(
            child: Text(
              message,
              style: AppText.bodySm.copyWith(
                color: tokens.primaryPillFg,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(width: AppSpace.sm),
            TextButton(
              onPressed: () {
                AppTheme.hapticTap();
                onAction!();
              },
              style: TextButton.styleFrom(
                foregroundColor: tokens.brandSoft,
                minimumSize: const Size(48, 48),
              ),
              child: Text(
                actionLabel!,
                style: AppText.label.copyWith(color: tokens.brandSoft),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
