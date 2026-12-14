import 'package:flutter/material.dart';

import '../../core/theme/app_tokens.dart';

class AppBackdrop extends StatelessWidget {
  const AppBackdrop({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(gradient: context.tokens.backdropGradient),
      child: child,
    );
  }
}
