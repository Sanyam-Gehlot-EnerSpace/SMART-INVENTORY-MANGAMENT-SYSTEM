import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import 'auth_controller.dart';

class ChangePasswordScreen extends ConsumerStatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  ConsumerState<ChangePasswordScreen> createState() =>
      _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends ConsumerState<ChangePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _currentController = TextEditingController();
  final _newController = TextEditingController();
  final _confirmController = TextEditingController();

  @override
  void dispose() {
    _currentController.dispose();
    _newController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final ok = await ref.read(authControllerProvider.notifier).changePassword(
          currentPassword: _currentController.text,
          newPassword: _newController.text,
        );
    if (ok) {
      AppTheme.hapticSuccess();
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final tokens = context.tokens;

    return AppBackdrop(
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Change Password'),
          actions: [
            IconButton(
              onPressed: authState.isLoading
                  ? null
                  : () => ref.read(authControllerProvider.notifier).logout(),
              icon: const Icon(Icons.logout_rounded),
              tooltip: 'Sign Out',
            ),
          ],
        ),
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: EdgeInsets.all(AppTheme.horizontalPadding(context)),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 460),
                child: GlassCard(
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Set a new password to continue',
                      style: AppText.h2.copyWith(color: tokens.textPrimary),
                    ),
                    const SizedBox(height: AppSpace.xs),
                    Text(
                      'Use 8-64 characters with uppercase, lowercase, number, and symbol.',
                      style:
                          AppText.bodySm.copyWith(color: tokens.textSecondary),
                    ),
                    const SizedBox(height: AppSpace.xl),
                    if (authState.errorMessage != null) ...[
                      Container(
                        padding: const EdgeInsets.all(AppSpace.md),
                        decoration: BoxDecoration(
                          color: AppColors.criticalBg,
                          borderRadius: BorderRadius.circular(AppRadius.inner),
                        ),
                        child: Text(
                          authState.errorMessage!,
                          style: AppText.bodySm.copyWith(
                            color: AppColors.critical,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpace.lg),
                    ],
                    AppTextField(
                      controller: _currentController,
                      label: 'Current password',
                      errorText: authState.fieldErrors['currentPassword'],
                      obscureText: true,
                      textInputAction: TextInputAction.next,
                      enabled: !authState.isLoading,
                      validator: (v) => v == null || v.isEmpty
                          ? 'Enter current password'
                          : null,
                    ),
                    const SizedBox(height: AppSpace.lg),
                    AppTextField(
                      controller: _newController,
                      label: 'New password',
                      errorText: authState.fieldErrors['newPassword'],
                      obscureText: true,
                      textInputAction: TextInputAction.next,
                      enabled: !authState.isLoading,
                      validator: (v) {
                        if (v == null || v.length < 8 || v.length > 64) {
                          return 'Password must be 8-64 characters';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: AppSpace.lg),
                    AppTextField(
                      controller: _confirmController,
                      label: 'Confirm new password',
                      obscureText: true,
                      textInputAction: TextInputAction.done,
                      enabled: !authState.isLoading,
                      onFieldSubmitted: (_) => _submit(),
                      validator: (v) {
                        if (v != _newController.text) {
                          return 'Passwords do not match';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: AppSpace.x2),
                    PillButton(
                      label: 'Update Password',
                      isLoading: authState.isLoading,
                      onPressed: _submit,
                    ),
                  ],
                ),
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
