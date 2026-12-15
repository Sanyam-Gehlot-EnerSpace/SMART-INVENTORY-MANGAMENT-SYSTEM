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

class FloatingPillNavBar extends StatefulWidget {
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
  State<FloatingPillNavBar> createState() => _FloatingPillNavBarState();
}

class _FloatingPillNavBarState extends State<FloatingPillNavBar> {
  static const Curve _springCurve = Cubic(0.34, 1.56, 0.64, 1.0);
  double? _dragFocus;
  int? _pressedSlot;
  int? _lastHapticSlot;

  double _scaleForSlot(int slotIndex) {
    final focal =
        _dragFocus ?? _pressedSlot?.toDouble() ?? widget.currentIndex.toDouble();
    final distance = (slotIndex - focal).abs();
    if (distance <= 0.0) return 1.4;
    if (distance < 1.0) return 1.4 - (0.25 * distance);
    if (distance == 1.0) return 1.15;
    if (distance < 2.0) return 1.15 - (0.15 * (distance - 1.0));
    return 1.0;
  }

  double _scaleForScan() {
    final focal =
        _dragFocus ?? _pressedSlot?.toDouble() ?? widget.currentIndex.toDouble();
    final distance = (FloatingPillNavBar._scanIndex - focal).abs();
    if (distance < 0.6) return 1.12;
    if (distance <= 1.1) return 1.06;
    return 1.0;
  }

  void _updateDrag(double localDx, double totalWidth) {
    if (totalWidth <= 0) return;
    final focus = ((localDx / totalWidth) * 5.0 - 0.5).clamp(0.0, 4.0);
    final nearest = focus.round().clamp(0, 4);
    if (nearest != _lastHapticSlot) {
      _lastHapticSlot = nearest;
      AppTheme.hapticTap();
    }
    if (_dragFocus != focus) {
      setState(() => _dragFocus = focus);
    }
  }

  void _endDrag({required bool select}) {
    final target = _dragFocus?.round().clamp(0, 4);
    setState(() {
      _dragFocus = null;
      _lastHapticSlot = null;
    });
    if (select && target != null) {
      widget.onSelect(target);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final width = MediaQuery.sizeOf(context).width;
    final isCompact = width < 360;
    final sidePadding = isCompact ? AppSpace.md : AppSpace.xl;
    final centerGap = isCompact ? 56.0 : 68.0;
    final highlightedIndex = _dragFocus?.round().clamp(0, 4);

    return SafeArea(
      top: false,
      minimum: EdgeInsets.fromLTRB(sidePadding, 0, sidePadding, AppSpace.lg),
      child: Center(
        heightFactor: 1.0,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: LayoutBuilder(
            builder: (context, constraints) {
              final barWidth = constraints.maxWidth;
              return GestureDetector(
                behavior: HitTestBehavior.translucent,
                onHorizontalDragStart: (d) =>
                    _updateDrag(d.localPosition.dx, barWidth),
                onHorizontalDragUpdate: (d) =>
                    _updateDrag(d.localPosition.dx, barWidth),
                onHorizontalDragEnd: (_) => _endDrag(select: true),
                onHorizontalDragCancel: () => _endDrag(select: false),
                child: Stack(
                  clipBehavior: Clip.none,
                  alignment: Alignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppSpace.sm,
                        vertical: AppSpace.sm,
                      ),
                      decoration: BoxDecoration(
                        color: tokens.card,
                        borderRadius: BorderRadius.circular(AppRadius.pill),
                        border: Border.all(color: tokens.cardBorder),
                        boxShadow: AppShadow.float,
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                              children: [
                                _DockNavSlot(
                                  tab: widget.tabs[0],
                                  selected: widget.currentIndex == 0,
                                  hovered: highlightedIndex == 0 ||
                                      _pressedSlot == 0,
                                  scale: _scaleForSlot(0),
                                  springCurve: _springCurve,
                                  onHighlight: (active) => setState(
                                    () => _pressedSlot = active ? 0 : null,
                                  ),
                                  onTap: () => widget.onSelect(0),
                                ),
                                _DockNavSlot(
                                  tab: widget.tabs[1],
                                  selected: widget.currentIndex == 1,
                                  hovered: highlightedIndex == 1 ||
                                      _pressedSlot == 1,
                                  scale: _scaleForSlot(1),
                                  springCurve: _springCurve,
                                  onHighlight: (active) => setState(
                                    () => _pressedSlot = active ? 1 : null,
                                  ),
                                  onTap: () => widget.onSelect(1),
                                ),
                              ],
                            ),
                          ),
                          SizedBox(width: centerGap),
                          Expanded(
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                              children: [
                                _DockNavSlot(
                                  tab: widget.tabs[3],
                                  selected: widget.currentIndex == 3,
                                  hovered: highlightedIndex == 3 ||
                                      _pressedSlot == 3,
                                  scale: _scaleForSlot(3),
                                  springCurve: _springCurve,
                                  onHighlight: (active) => setState(
                                    () => _pressedSlot = active ? 3 : null,
                                  ),
                                  onTap: () => widget.onSelect(3),
                                ),
                                _DockNavSlot(
                                  tab: widget.tabs[4],
                                  selected: widget.currentIndex == 4,
                                  hovered: highlightedIndex == 4 ||
                                      _pressedSlot == 4,
                                  scale: _scaleForSlot(4),
                                  springCurve: _springCurve,
                                  onHighlight: (active) => setState(
                                    () => _pressedSlot = active ? 4 : null,
                                  ),
                                  onTap: () => widget.onSelect(4),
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
                        selected:
                            widget.currentIndex == FloatingPillNavBar._scanIndex,
                        hovered:
                            highlightedIndex == FloatingPillNavBar._scanIndex,
                        dockScale: _scaleForScan(),
                        springCurve: _springCurve,
                        onTap: () =>
                            widget.onSelect(FloatingPillNavBar._scanIndex),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _DockNavSlot extends StatelessWidget {
  const _DockNavSlot({
    required this.tab,
    required this.selected,
    required this.hovered,
    required this.scale,
    required this.springCurve,
    required this.onHighlight,
    required this.onTap,
  });

  final ShellTab tab;
  final bool selected;
  final bool hovered;
  final double scale;
  final Curve springCurve;
  final ValueChanged<bool> onHighlight;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    final duration = AppTheme.motionDuration(
      context,
      const Duration(milliseconds: 240),
    );
    final activeHighlight = selected || hovered;

    return Tooltip(
      message: tab.label,
      child: Semantics(
        button: true,
        selected: selected,
        label: tab.label,
        excludeSemantics: true,
        child: Material(
          color: Colors.transparent,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onHighlightChanged: onHighlight,
            onTap: onTap,
            child: SizedBox(
              width: AppTheme.minTouchTarget,
              height: AppTheme.minTouchTarget,
              child: Center(
                child: RepaintBoundary(
                  child: AnimatedScale(
                    scale: scale,
                    duration: duration,
                    curve: reducedMotion ? Curves.linear : springCurve,
                    child: AnimatedContainer(
                      duration: duration,
                      curve: AppTheme.softEase,
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: selected
                            ? tokens.primaryPillBg
                            : (hovered ? tokens.brandTint : tokens.muted),
                      ),
                      child: Icon(
                        activeHighlight ? tab.activeIcon : tab.icon,
                        size: 20,
                        color: selected
                            ? tokens.primaryPillFg
                            : (hovered
                                ? tokens.brand
                                : tokens.textSecondary),
                      ),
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

class _RaisedScanButton extends StatefulWidget {
  const _RaisedScanButton({
    required this.selected,
    required this.hovered,
    required this.dockScale,
    required this.springCurve,
    required this.onTap,
  });

  final bool selected;
  final bool hovered;
  final double dockScale;
  final Curve springCurve;
  final VoidCallback onTap;

  @override
  State<_RaisedScanButton> createState() => _RaisedScanButtonState();
}

class _RaisedScanButtonState extends State<_RaisedScanButton> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final tokens = context.tokens;
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    final targetScale = _pressed ? 0.94 : widget.dockScale;

    return Tooltip(
      message: 'Scan',
      child: Semantics(
        button: true,
        selected: widget.selected,
        label: 'Scan',
        excludeSemantics: true,
        child: RepaintBoundary(
          child: AnimatedScale(
            scale: targetScale,
            duration: AppTheme.motionDuration(
              context,
              const Duration(milliseconds: 240),
            ),
            curve: reducedMotion ? Curves.linear : widget.springCurve,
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
                      color: (widget.selected || widget.hovered)
                          ? tokens.primaryPillBg
                          : Colors.white.withValues(alpha: 0.85),
                      width: (widget.selected || widget.hovered) ? 2.5 : 2,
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
