import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_text.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/theme/app_tokens.dart';
import '../../../shared/widgets/widgets.dart';
import 'auth_controller.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _otpFormKey = GlobalKey<FormState>();
  final _identifierController = TextEditingController();
  final _passwordController = TextEditingController();
  final _otpController = TextEditingController();

  @override
  void dispose() {
    _identifierController.dispose();
    _passwordController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final ok = await ref.read(authControllerProvider.notifier).login(
          identifier: _identifierController.text,
          password: _passwordController.text,
        );
    if (ok) {
      await AppTheme.hapticSuccess();
    }
  }

  Future<void> _submitOtp() async {
    if (!_otpFormKey.currentState!.validate()) return;
    final ok = await ref.read(authControllerProvider.notifier).verifyTwoFactor(
          code: _otpController.text,
        );
    if (ok) {
      _otpController.clear();
      await AppTheme.hapticSuccess();
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final tokens = context.tokens;

    return AppBackdrop(
      child: Scaffold(
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: EdgeInsets.symmetric(
                horizontal: AppTheme.horizontalPadding(context),
                vertical: AppSpace.xl,
              ),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: GlassCard(
                  child: authState.twoFactorChallengeToken != null
                      ? Form(
                          key: _otpFormKey,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Center(
                                child: Container(
                                  width: 56,
                                  height: 56,
                                  decoration: const BoxDecoration(
                                    shape: BoxShape.circle,
                                    gradient: AppColors.gradBarActive,
                                  ),
                                  child: const Icon(
                                    Icons.verified_user_outlined,
                                    size: 28,
                                    color: Colors.white,
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpace.lg),
                              Text(
                                'Two-Factor Verification',
                                style:
                                    AppText.h1.copyWith(color: tokens.textPrimary),
                                textAlign: TextAlign.center,
                              ),
                              const SizedBox(height: AppSpace.xs),
                              Text(
                                'Enter the 6-digit authenticator code or a backup code',
                                style: AppText.bodySm.copyWith(
                                  color: tokens.textSecondary,
                                ),
                                textAlign: TextAlign.center,
                              ),
                              const SizedBox(height: AppSpace.x2),
                              if (authState.errorMessage != null) ...[
                                Container(
                                  padding: const EdgeInsets.all(AppSpace.md),
                                  decoration: BoxDecoration(
                                    color: AppColors.criticalBg,
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.inner),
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
                                controller: _otpController,
                                label: 'Verification code',
                                hint: '123456 or XXXX-XXXX',
                                prefixIcon: Icons.security_rounded,
                                keyboardType: TextInputType.text,
                                textInputAction: TextInputAction.done,
                                enabled: !authState.isLoading,
                                onFieldSubmitted: (_) => _submitOtp(),
                                validator: (value) {
                                  if (value == null ||
                                      value.trim().length < 6) {
                                    return 'Enter at least 6 characters';
                                  }
                                  return null;
                                },
                              ),
                              const SizedBox(height: AppSpace.x2),
                              PillButton(
                                label: 'Verify & Sign In',
                                isLoading: authState.isLoading,
                                onPressed: _submitOtp,
                              ),
                              const SizedBox(height: AppSpace.sm),
                              TextButton(
                                onPressed: authState.isLoading
                                    ? null
                                    : () {
                                        _otpController.clear();
                                        ref
                                            .read(
                                                authControllerProvider.notifier)
                                            .cancelTwoFactorChallenge();
                                      },
                                child: const Text('Back to sign in'),
                              ),
                            ],
                          ),
                        )
                      : Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Center(
                          child: Container(
                            width: 56,
                            height: 56,
                            decoration: const BoxDecoration(
                              shape: BoxShape.circle,
                              gradient: AppColors.gradBarActive,
                            ),
                            child: const Icon(
                              Icons.inventory_2_rounded,
                              size: 28,
                              color: Colors.white,
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpace.lg),
                        Text(
                          'Smart Inventory',
                          style: AppText.h1.copyWith(color: tokens.textPrimary),
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: AppSpace.xs),
                        Text(
                          'Sign in with your email or phone number',
                          style: AppText.bodySm.copyWith(
                            color: tokens.textSecondary,
                          ),
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: AppSpace.x2),
                        if (authState.errorMessage != null) ...[
                          Container(
                            padding: const EdgeInsets.all(AppSpace.md),
                            decoration: BoxDecoration(
                              color: AppColors.criticalBg,
                              borderRadius:
                                  BorderRadius.circular(AppRadius.inner),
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
                          controller: _identifierController,
                          label: 'Email or phone',
                          hint: 'staff@smartinventory.local',
                          prefixIcon: Icons.person_outline_rounded,
                          keyboardType: TextInputType.emailAddress,
                          textInputAction: TextInputAction.next,
                          enabled: !authState.isLoading,
                          validator: (value) {
                            if (value == null || value.trim().isEmpty) {
                              return 'Enter your email or phone number';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: AppSpace.lg),
                        AppTextField(
                          controller: _passwordController,
                          label: 'Password',
                          prefixIcon: Icons.lock_outline_rounded,
                          obscureText: true,
                          textInputAction: TextInputAction.done,
                          enabled: !authState.isLoading,
                          onFieldSubmitted: (_) => _submit(),
                          validator: (value) {
                            if (value == null || value.isEmpty) {
                              return 'Enter your password';
                            }
                            return null;
                          },
                        ),
                        const SizedBox(height: AppSpace.x2),
                        PillButton(
                          label: 'Sign In',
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
