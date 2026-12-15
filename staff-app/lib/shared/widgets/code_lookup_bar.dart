import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';
import 'glass_card.dart';

/// Shared barcode/SKU lookup row that stacks below 360dp when text is enlarged.
class CodeLookupBar extends StatelessWidget {
  const CodeLookupBar({
    super.key,
    required this.controller,
    required this.actionLabel,
    required this.onSubmit,
    this.isLoading = false,
    this.hintText = 'Enter barcode or SKU',
    this.wrapInCard = true,
  });

  final TextEditingController controller;
  final String actionLabel;
  final ValueChanged<String> onSubmit;
  final bool isLoading;
  final String hintText;
  final bool wrapInCard;

  @override
  Widget build(BuildContext context) {
    final textScale = MediaQuery.textScalerOf(context).scale(14) / 14;
    final content = LayoutBuilder(
      builder: (context, constraints) {
        final stack = constraints.maxWidth < 300 ||
            (constraints.maxWidth < 360 && textScale > 1.4);

        final input = TextField(
          controller: controller,
          textInputAction: TextInputAction.search,
          onSubmitted: onSubmit,
          decoration: InputDecoration(
            hintText: hintText,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(AppRadius.inner),
            ),
          ),
        );

        final button = ConstrainedBox(
          constraints: const BoxConstraints(minHeight: AppTheme.minTouchTarget),
          child: FilledButton(
            onPressed: isLoading ? null : () => onSubmit(controller.text),
            child: isLoading
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(actionLabel, maxLines: 1, overflow: TextOverflow.ellipsis),
          ),
        );

        if (stack) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              input,
              const SizedBox(height: AppSpace.sm),
              button,
            ],
          );
        }

        return Row(
          children: [
            Expanded(child: input),
            const SizedBox(width: AppSpace.sm),
            button,
          ],
        );
      },
    );

    if (!wrapInCard) return content;
    return GlassCard(
      padding: const EdgeInsets.all(AppSpace.lg),
      child: content,
    );
  }
}
