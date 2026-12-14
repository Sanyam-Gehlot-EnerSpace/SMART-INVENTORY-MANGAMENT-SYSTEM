import 'package:flutter/material.dart';

import '../../core/theme/app_text.dart';
import '../../core/theme/app_tokens.dart';
import 'pill_button.dart';

Future<void> showFeaturePlaceholderSheet(
  BuildContext context, {
  required String title,
  required String milestone,
  String? detail,
}) {
  return showModalBottomSheet<void>(
    context: context,
    backgroundColor: Colors.transparent,
    builder: (ctx) {
      final tokens = ctx.tokens;
      return Container(
        margin: const EdgeInsets.all(AppSpace.lg),
        padding: const EdgeInsets.all(AppSpace.xl),
        decoration: BoxDecoration(
          color: tokens.cardRaised,
          borderRadius: BorderRadius.circular(AppRadius.card),
          border: Border.all(color: tokens.cardBorder),
          boxShadow: AppShadow.float,
        ),
        child: SafeArea(
          top: false,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                title,
                style: AppText.h2.copyWith(color: tokens.textPrimary),
              ),
              const SizedBox(height: AppSpace.sm),
              Text(
                detail ??
                    '$title will be implemented in Milestone $milestone.',
                style: AppText.bodySm.copyWith(color: tokens.textSecondary),
              ),
              const SizedBox(height: AppSpace.xl),
              PillButton(
                label: 'Got it',
                showArrow: false,
                onPressed: () => Navigator.of(ctx).pop(),
              ),
            ],
          ),
        ),
      );
    },
  );
}
