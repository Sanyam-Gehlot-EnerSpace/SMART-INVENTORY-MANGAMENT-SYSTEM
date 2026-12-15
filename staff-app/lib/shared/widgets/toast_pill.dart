import 'package:flutter/material.dart';

import '../../core/theme/app_text.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';

class ToastPill extends StatelessWidget {
  const ToastPill({
    super.key,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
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
