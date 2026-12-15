import 'package:flutter/material.dart';

import '../../core/theme/app_text.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';

class QtyStepper extends StatelessWidget {
  const QtyStepper({
    super.key,
    required this.value,
    required this.onChanged,
    this.min = 0,
    this.max,
    this.step = 1,
    this.unitSymbol,
  });

  final num value;
  final ValueChanged<num> onChanged;
  final num min;
  final num? max;
  final num step;
  final String? unitSymbol;

  void _update(num next) {
    final clampedLow = next < min ? min : next;
    final clamped =
        max != null && clampedLow > max! ? max! : clampedLow;
    AppTheme.hapticTap();
    onChanged(clamped);
  }

  Future<void> _editNumber(BuildContext context) async {
    final controller = TextEditingController(text: _fmt(value));
    final entered = await showDialog<num>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Enter quantity'),
        content: TextField(
          controller: controller,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          autofocus: true,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              final parsed = num.tryParse(controller.text.trim());
              Navigator.of(ctx).pop(parsed);
            },
            child: const Text('Apply'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (entered != null) {
      _update(entered);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _StepBtn(
          icon: Icons.remove_rounded,
          semanticLabel: 'Decrease quantity',
          onTap: value <= min ? null : () => _update(value - step),
        ),
        Flexible(
          child: InkWell(
            borderRadius: BorderRadius.circular(AppRadius.inner),
            onTap: () => _editNumber(context),
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                minWidth: 52,
                minHeight: AppTheme.minTouchTarget,
              ),
              child: Center(
                widthFactor: 1,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: AppSpace.sm),
                  child: Text(
                    unitSymbol != null && unitSymbol!.isNotEmpty
                        ? '${_fmt(value)} $unitSymbol'
                        : _fmt(value),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.h2.copyWith(
                      color: tokens.textPrimary,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
        _StepBtn(
          icon: Icons.add_rounded,
          semanticLabel: 'Increase quantity',
          onTap: max != null && value >= max!
              ? null
              : () => _update(value + step),
        ),
      ],
    );
  }

  String _fmt(num v) =>
      v == v.toInt() ? v.toInt().toString() : v.toStringAsFixed(2);
}

class _StepBtn extends StatelessWidget {
  const _StepBtn({
    required this.icon,
    required this.semanticLabel,
    required this.onTap,
  });

  final IconData icon;
  final String semanticLabel;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return Semantics(
      button: true,
      label: semanticLabel,
      child: Material(
        color: onTap == null
            ? tokens.muted.withValues(alpha: 0.5)
            : tokens.muted,
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: SizedBox(
            width: 48,
            height: 48,
            child: Icon(
              icon,
              color: onTap == null ? tokens.textTertiary : tokens.textPrimary,
            ),
          ),
        ),
      ),
    );
  }
}
