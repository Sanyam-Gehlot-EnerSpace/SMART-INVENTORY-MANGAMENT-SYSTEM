import 'package:flutter/material.dart';

import '../../core/theme/app_text.dart';
import '../../core/theme/app_tokens.dart';

class BinChip extends StatelessWidget {
  const BinChip({super.key, required this.code});

  final String code;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpace.md,
        vertical: AppSpace.xs,
      ),
      decoration: BoxDecoration(
        color: tokens.muted,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Text(
        code,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: AppText.mono.copyWith(color: tokens.textPrimary),
      ),
    );
  }
}
