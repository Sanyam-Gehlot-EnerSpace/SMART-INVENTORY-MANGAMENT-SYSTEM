import 'package:flutter/material.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_text.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';

enum PillButtonVariant { primary, secondary, ghost, danger }

class PillButton extends StatefulWidget {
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
  State<PillButton> createState() => _PillButtonState();
}

class _PillButtonState extends State<PillButton> {
  bool _pressed = false;

  void _setPressed(bool value) {
    if (_pressed == value) return;
    setState(() => _pressed = value);
  }

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;

    final (Color bg, Color fg, BorderSide? border) = switch (widget.variant) {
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

    final effectiveOnPressed = widget.isLoading || widget.onPressed == null
        ? null
        : () {
            AppTheme.hapticSuccess();
            widget.onPressed!();
          };

    final minHeight = widget.height < AppTheme.minTouchTarget
        ? AppTheme.minTouchTarget
        : widget.height;

    return AnimatedScale(
      scale: _pressed && effectiveOnPressed != null ? 0.97 : 1.0,
      duration: AppTheme.motionDuration(context, AppTheme.motionFast),
      curve: AppTheme.softEase,
      child: Material(
        color: effectiveOnPressed == null ? bg.withValues(alpha: 0.55) : bg,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          side: border ?? BorderSide.none,
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          onHighlightChanged: (active) => _setPressed(active),
          onTap: effectiveOnPressed,
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: minHeight),
            child: SizedBox(
              width: widget.expand ? double.infinity : null,
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpace.lg,
                  vertical: AppSpace.md,
                ),
                child: Center(
                  widthFactor: widget.expand ? null : 1.0,
                  child: widget.isLoading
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
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            if (widget.icon != null) ...[
                              Icon(widget.icon, color: fg, size: 18),
                              const SizedBox(width: AppSpace.sm),
                            ],
                            Flexible(
                              child: Text(
                                widget.label,
                                maxLines: 2,
                                textAlign: TextAlign.center,
                                overflow: TextOverflow.ellipsis,
                                style: AppText.body.copyWith(
                                  color: fg,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            if (widget.showArrow &&
                                widget.variant == PillButtonVariant.primary) ...[
                              const SizedBox(width: AppSpace.sm),
                              Icon(Icons.north_east_rounded, color: fg, size: 18),
                            ],
                          ],
                        ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
