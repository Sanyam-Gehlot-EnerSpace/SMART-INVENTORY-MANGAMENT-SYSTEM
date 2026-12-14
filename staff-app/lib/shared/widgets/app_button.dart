import 'package:flutter/material.dart';

import 'pill_button.dart';

class AppButton extends StatelessWidget {
  const AppButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.isLoading = false,
    this.outlined = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool isLoading;
  final bool outlined;

  @override
  Widget build(BuildContext context) {
    return PillButton(
      label: label,
      onPressed: onPressed,
      icon: icon,
      isLoading: isLoading,
      variant:
          outlined ? PillButtonVariant.secondary : PillButtonVariant.primary,
      showArrow: !outlined,
    );
  }
}
