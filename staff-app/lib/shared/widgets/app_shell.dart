import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/network/connectivity_provider.dart';
import '../../core/theme/app_text.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/app_tokens.dart';
import '../../features/alerts/data/alerts_repository.dart';
import '../../features/alerts/domain/app_notification.dart';
import 'app_backdrop.dart';
import 'offline_banner.dart';

class AppShell extends ConsumerStatefulWidget {
  const AppShell({
    super.key,
    required this.navigationShell,
    this.isOffline,
  });

  final StatefulNavigationShell navigationShell;
  final bool? isOffline;

  @override
  ConsumerState<AppShell> createState() => _AppShellState();
}

class _AppShellState extends ConsumerState<AppShell>
    with WidgetsBindingObserver {
  static const _tabs = [
    ShellTab(icon: Icons.home_outlined, activeIcon: Icons.home_rounded, label: 'Home'),
    ShellTab(icon: Icons.checklist_outlined, activeIcon: Icons.checklist_rounded, label: 'Tasks'),
    ShellTab(icon: Icons.qr_code_scanner_outlined, activeIcon: Icons.qr_code_scanner_rounded, label: 'Scan'),
    ShellTab(icon: Icons.inventory_2_outlined, activeIcon: Icons.inventory_2_rounded, label: 'Inventory'),
    ShellTab(icon: Icons.person_outline_rounded, activeIcon: Icons.person_rounded, label: 'Profile'),
  ];

  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _pollTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (mounted) {
        unawaited(ref.read(alertsUnreadControllerProvider.notifier).pollNow());
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) {
      unawaited(ref.read(alertsUnreadControllerProvider.notifier).pollNow());
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _pollTimer?.cancel();
    super.dispose();
  }

  void _onTap(int index) {
    AppTheme.hapticTap();
    widget.navigationShell.goBranch(
      index,
      initialLocation: index == widget.navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context) {
    final bool offline = widget.isOffline ?? (ref.watch(isOfflineProvider) == true);
    final bannerAlert = ref.watch(
      alertsUnreadControllerProvider.select((s) => s.bannerAlert),
    );
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;
    return AppBackdrop(
      child: Scaffold(
        extendBody: true,
        body: Column(
          children: [
            OfflineBanner(isOffline: offline),
            if (bannerAlert != null)
              _InAppAlertBanner(
                alert: bannerAlert,
                onTap: () {
                  ref
                      .read(alertsUnreadControllerProvider.notifier)
                      .dismissBanner();
                  context.push('/alerts');
                },
                onDismiss: () => ref
                    .read(alertsUnreadControllerProvider.notifier)
                    .dismissBanner(),
              ),
            Expanded(child: widget.navigationShell),
          ],
        ),
        bottomNavigationBar: keyboardOpen
            ? null
            : FloatingPillNavBar(
                tabs: _tabs,
                currentIndex: widget.navigationShell.currentIndex,
                onSelect: _onTap,
              ),
      ),
    );
  }
}

class _InAppAlertBanner extends StatelessWidget {
  const _InAppAlertBanner({
    required this.alert,
    required this.onTap,
    required this.onDismiss,
  });

  final AppNotification alert;
  final VoidCallback onTap;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpace.lg,
          AppSpace.xs,
          AppSpace.lg,
          AppSpace.xs,
        ),
        child: Material(
          color: tokens.primaryPillBg,
          borderRadius: BorderRadius.circular(AppRadius.inner),
          elevation: 4,
          child: InkWell(
            borderRadius: BorderRadius.circular(AppRadius.inner),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpace.md,
                vertical: AppSpace.sm,
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.notifications_active_rounded,
                    size: 18,
                    color: tokens.primaryPillFg,
                  ),
                  const SizedBox(width: AppSpace.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          alert.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppText.label.copyWith(
                            color: tokens.primaryPillFg,
                          ),
                        ),
                        Text(
                          alert.body,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppText.bodySm.copyWith(
                            color: tokens.primaryPillFg.withValues(alpha: 0.85),
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Dismiss alert',
                    onPressed: onDismiss,
                    icon: Icon(
                      Icons.close_rounded,
                      size: 18,
                      color: tokens.primaryPillFg,
                    ),
                  ),
                ],
              ),
            ),
          ),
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
    final width = MediaQuery.sizeOf(context).width;
    final isUltraCompact = width < 340;
    final isTight = width < 390;
    final sidePadding = isUltraCompact
        ? AppSpace.sm
        : (isTight ? AppSpace.md : AppSpace.xl);
    final innerHorizontalPad = isTight ? 6.0 : AppSpace.sm;
    final centerGap = isUltraCompact ? 48.0 : (isTight ? 52.0 : 68.0);

    return SafeArea(
      top: false,
      minimum: EdgeInsets.fromLTRB(sidePadding, 0, sidePadding, AppSpace.lg),
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.center,
        children: [
          Container(
            padding: EdgeInsets.symmetric(
              horizontal: innerHorizontalPad,
              vertical: AppSpace.sm,
            ),
            decoration: BoxDecoration(
              color: tokens.card.withValues(alpha: 0.96),
              borderRadius: BorderRadius.circular(AppRadius.pill),
              border: Border.all(color: tokens.cardBorder),
              boxShadow: AppShadow.float,
            ),
            child: Row(
              children: [
                Expanded(
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      if (currentIndex == 0)
                        Flexible(
                          fit: FlexFit.loose,
                          child: _NavSlot(
                            tab: tabs[0],
                            selected: true,
                            compact: isUltraCompact,
                            tight: isTight,
                            onTap: () => onSelect(0),
                          ),
                        )
                      else
                        _NavSlot(
                          tab: tabs[0],
                          selected: false,
                          compact: isUltraCompact,
                          tight: isTight,
                          onTap: () => onSelect(0),
                        ),
                      const SizedBox(width: AppSpace.xs),
                      if (currentIndex == 1)
                        Flexible(
                          fit: FlexFit.loose,
                          child: _NavSlot(
                            tab: tabs[1],
                            selected: true,
                            compact: isUltraCompact,
                            tight: isTight,
                            onTap: () => onSelect(1),
                          ),
                        )
                      else
                        _NavSlot(
                          tab: tabs[1],
                          selected: false,
                          compact: isUltraCompact,
                          tight: isTight,
                          onTap: () => onSelect(1),
                        ),
                    ],
                  ),
                ),
                SizedBox(width: centerGap),
                Expanded(
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      if (currentIndex == 3)
                        Flexible(
                          fit: FlexFit.loose,
                          child: _NavSlot(
                            tab: tabs[3],
                            selected: true,
                            compact: isUltraCompact,
                            tight: isTight,
                            onTap: () => onSelect(3),
                          ),
                        )
                      else
                        _NavSlot(
                          tab: tabs[3],
                          selected: false,
                          compact: isUltraCompact,
                          tight: isTight,
                          onTap: () => onSelect(3),
                        ),
                      const SizedBox(width: AppSpace.xs),
                      if (currentIndex == 4)
                        Flexible(
                          fit: FlexFit.loose,
                          child: _NavSlot(
                            tab: tabs[4],
                            selected: true,
                            compact: isUltraCompact,
                            tight: isTight,
                            onTap: () => onSelect(4),
                          ),
                        )
                      else
                        _NavSlot(
                          tab: tabs[4],
                          selected: false,
                          compact: isUltraCompact,
                          tight: isTight,
                          onTap: () => onSelect(4),
                        ),
                    ],
                  ),
                ),
              ],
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
    required this.compact,
    required this.tight,
    required this.onTap,
  });

  final ShellTab tab;
  final bool selected;
  final bool compact;
  final bool tight;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final textScale = MediaQuery.textScalerOf(context).scale(1.0);
    final showLabel = selected && !compact && textScale <= 1.5;

    return Semantics(
      button: true,
      selected: selected,
      label: tab.label,
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.pill),
        onTap: onTap,
        child: AnimatedContainer(
          duration: AppTheme.motionDuration(context, AppTheme.motionBase),
          curve: AppTheme.softEase,
          constraints: const BoxConstraints(
            minHeight: AppTheme.minTouchTarget,
            minWidth: AppTheme.minTouchTarget,
          ),
          padding: EdgeInsets.symmetric(
            horizontal: showLabel ? (tight ? 9.0 : AppSpace.md) : AppSpace.sm,
            vertical: AppSpace.sm,
          ),
          decoration: BoxDecoration(
            color: selected ? tokens.primaryPillBg : tokens.muted,
            borderRadius: BorderRadius.circular(AppRadius.pill),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                selected ? tab.activeIcon : tab.icon,
                size: tight && showLabel ? 18 : 20,
                color: selected ? tokens.primaryPillFg : tokens.textSecondary,
              ),
              if (showLabel) ...[
                SizedBox(width: tight ? 4 : 6),
                Flexible(
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerLeft,
                    child: Text(
                      tab.label,
                      maxLines: 1,
                      softWrap: false,
                      style: AppText.label.copyWith(color: tokens.primaryPillFg),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _RaisedScanButton extends StatefulWidget {
  const _RaisedScanButton({
    required this.selected,
    required this.onTap,
  });

  final bool selected;
  final VoidCallback onTap;

  @override
  State<_RaisedScanButton> createState() => _RaisedScanButtonState();
}

class _RaisedScanButtonState extends State<_RaisedScanButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;

    return Semantics(
      button: true,
      selected: widget.selected,
      label: 'Scan',
      excludeSemantics: true,
      child: AnimatedScale(
        scale: _pressed ? 0.94 : 1.0,
        duration: AppTheme.motionDuration(context, AppTheme.motionFast),
        curve: AppTheme.softEase,
        child: Material(
          color: Colors.transparent,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onHighlightChanged: (active) {
              if (_pressed != active) setState(() => _pressed = active);
            },
            onTap: widget.onTap,
            child: Container(
              width: 64,
              height: 64,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: tokens.brandGradient,
                boxShadow: AppShadow.float,
                border: Border.all(
                  color: widget.selected
                      ? tokens.primaryPillBg
                      : Colors.white.withValues(alpha: 0.85),
                  width: widget.selected ? 2.5 : 2,
                ),
              ),
              child: Icon(
                Icons.qr_code_scanner_rounded,
                color: tokens.textOnBrand,
                size: 28,
              ),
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
