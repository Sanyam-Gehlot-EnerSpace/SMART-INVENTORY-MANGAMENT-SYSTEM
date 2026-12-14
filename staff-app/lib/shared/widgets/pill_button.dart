import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_text.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';

enum PillButtonVariant { primary, secondary, ghost, danger }

class PillButton extends StatelessWidget {
  const PillButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = PillButtonVariant.primary,
    this.showArrow = true,
    this.icon,
    this.isLoading = false,
    this.height = AppTheme.primaryActionHeight,
    this.expand = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final PillButtonVariant variant;
  final bool showArrow;
  final IconData? icon;
  final bool isLoading;
  final double height;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;

    final (Color bg, Color fg, BorderSide? border) = switch (variant) {
      PillButtonVariant.primary => (
          tokens.primaryPillBg,
          tokens.primaryPillFg,
          null,
        ),
      PillButtonVariant.secondary => (
          tokens.cardRaised,
          tokens.textPrimary,
          BorderSide(color: tokens.cardBorder),
        ),
      PillButtonVariant.ghost => (
          Colors.transparent,
          tokens.textPrimary,
          null,
        ),
      PillButtonVariant.danger => (
          AppColors.criticalBg,
          AppColors.critical,
          null,
        ),
    };

    final effectiveOnPressed = isLoading || onPressed == null
        ? null
        : () {
            AppTheme.hapticSuccess();
            onPressed!();
          };

    return Material(
      color: effectiveOnPressed == null ? bg.withValues(alpha: 0.55) : bg,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.pill),
        side: border ?? BorderSide.none,
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.pill),
        onTap: effectiveOnPressed,
        child: SizedBox(
          height: height < AppTheme.minTouchTarget
              ? AppTheme.minTouchTarget
              : height,
          width: expand ? double.infinity : null,
          child: Padding(
            padding: EdgeInsets.symmetric(
              horizontal: expand ? 0 : AppSpace.lg,
            ),
            child: Center(
              widthFactor: expand ? null : 1.0,
              child: isLoading
                ? SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: fg,
                    ),
                  )
                : Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (icon != null) ...[
                        Icon(icon, color: fg, size: 18),
                        const SizedBox(width: AppSpace.sm),
                      ],
                      Text(
                        label,
                        style: AppText.body.copyWith(
                          color: fg,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      if (showArrow &&
                          variant == PillButtonVariant.primary) ...[
                        const SizedBox(width: AppSpace.sm),
                        Icon(Icons.north_east_rounded, color: fg, size: 18),
                      ],
                    ],
                  ),
          ),
        ),
        ),
      ),
    );
  }
}
