import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/network/connectivity_provider.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/app_text.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';
import 'app_backdrop.dart';
import 'offline_banner.dart';

class AppShell extends ConsumerWidget {
  const AppShell({
    super.key,
    required this.navigationShell,
    this.isOffline,
  });

  final StatefulNavigationShell navigationShell;
  final bool? isOffline;

  static const _tabs = [
    ShellTab(icon: Icons.home_outlined, activeIcon: Icons.home_rounded, label: 'Home'),
    ShellTab(icon: Icons.checklist_outlined, activeIcon: Icons.checklist_rounded, label: 'Tasks'),
    ShellTab(icon: Icons.qr_code_scanner_outlined, activeIcon: Icons.qr_code_scanner_rounded, label: 'Scan'),
    ShellTab(icon: Icons.inventory_2_outlined, activeIcon: Icons.inventory_2_rounded, label: 'Inventory'),
    ShellTab(icon: Icons.person_outline_rounded, activeIcon: Icons.person_rounded, label: 'Profile'),
  ];

  void _onTap(int index) {
    AppTheme.hapticTap();
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bool offline = isOffline ?? (ref.watch(isOfflineProvider) == true);
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;
    return AppBackdrop(
      child: Scaffold(
        extendBody: true,
        body: Column(
          children: [
            OfflineBanner(isOffline: offline),
            Expanded(child: navigationShell),
          ],
        ),
        bottomNavigationBar: keyboardOpen
            ? null
            : FloatingPillNavBar(
                tabs: _tabs,
                currentIndex: navigationShell.currentIndex,
                onSelect: _onTap,
              ),
      ),
    );
  }
}

class FloatingPillNavBar extends StatelessWidget {
  const FloatingPillNavBar({
    super.key,
    required this.tabs,
    required this.currentIndex,
    required this.onSelect,
  });

  final List<ShellTab> tabs;
  final int currentIndex;
  final ValueChanged<int> onSelect;

  static const int _scanIndex = 2;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;

    return SafeArea(
      top: false,
      minimum: const EdgeInsets.fromLTRB(AppSpace.xl, 0, AppSpace.xl, AppSpace.lg),
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.center,
        children: [
          Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(AppRadius.pill),
              boxShadow: AppShadow.float,
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.pill),
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: 10, sigmaY: 10),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpace.sm,
                    vertical: AppSpace.sm,
                  ),
                  decoration: BoxDecoration(
                    color: tokens.card.withValues(alpha: 0.88),
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                    border: Border.all(color: tokens.cardBorder),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      _NavSlot(
                        tab: tabs[0],
                        selected: currentIndex == 0,
                        onTap: () => onSelect(0),
                      ),
                      _NavSlot(
                        tab: tabs[1],
                        selected: currentIndex == 1,
                        onTap: () => onSelect(1),
                      ),
                      const SizedBox(width: 72),
                      _NavSlot(
                        tab: tabs[3],
                        selected: currentIndex == 3,
                        onTap: () => onSelect(3),
                      ),
                      _NavSlot(
                        tab: tabs[4],
                        selected: currentIndex == 4,
                        onTap: () => onSelect(4),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            top: -14,
            child: _RaisedScanButton(
              selected: currentIndex == _scanIndex,
              onTap: () => onSelect(_scanIndex),
            ),
          ),
        ],
      ),
    );
  }
}

class _NavSlot extends StatelessWidget {
  const _NavSlot({
    required this.tab,
    required this.selected,
    required this.onTap,
  });

  final ShellTab tab;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;

    return Semantics(
      button: true,
      selected: selected,
      label: tab.label,
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.pill),
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 240),
          curve: AppTheme.softEase,
          constraints: const BoxConstraints(
            minHeight: AppTheme.minTouchTarget,
            minWidth: AppTheme.minTouchTarget,
          ),
          padding: EdgeInsets.symmetric(
            horizontal: selected ? AppSpace.md : AppSpace.sm,
            vertical: AppSpace.sm,
          ),
          decoration: BoxDecoration(
            color: selected ? tokens.primaryPillBg : tokens.muted,
            borderRadius: BorderRadius.circular(AppRadius.pill),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                selected ? tab.activeIcon : tab.icon,
                size: 20,
                color: selected ? tokens.primaryPillFg : tokens.textSecondary,
              ),
              if (selected) ...[
                const SizedBox(width: 6),
                Text(
                  tab.label,
                  style: AppText.label.copyWith(color: tokens.primaryPillFg),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _RaisedScanButton extends StatelessWidget {
  const _RaisedScanButton({
    required this.selected,
    required this.onTap,
  });

  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;

    return Semantics(
      button: true,
      selected: selected,
      label: 'Scan',
      excludeSemantics: true,
      child: Material(
        color: Colors.transparent,
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: AppColors.gradBarActive,
              boxShadow: AppShadow.float,
              border: Border.all(
                color: selected
                    ? tokens.primaryPillBg
                    : Colors.white.withValues(alpha: 0.85),
                width: selected ? 2.5 : 2,
              ),
            ),
            child: const Icon(
              Icons.qr_code_scanner_rounded,
              color: Colors.white,
              size: 28,
            ),
          ),
        ),
      ),
    );
  }
}

class ShellTab {
  const ShellTab({
    required this.icon,
    required this.activeIcon,
    required this.label,
  });

  final IconData icon;
  final IconData activeIcon;
  final String label;
}
