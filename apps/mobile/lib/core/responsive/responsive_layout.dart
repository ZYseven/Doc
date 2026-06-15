import 'package:flutter/widgets.dart';

import 'responsive_breakpoints.dart';

/// Central location for responsive-layout predicates.
///
/// Usage:
/// ```dart
/// final useTablet = ResponsiveLayout.useTabletLayout(context);
/// ```
///
/// For unit-testable pure logic, use [shouldUseTabletLayout].
class ResponsiveLayout {
  ResponsiveLayout._();

  /// Pure-logic predicate — suitable for unit testing without a [BuildContext].
  ///
  /// Returns `true` when [width] meets the minimum breakpoint AND is wider
  /// than [height] (landscape).
  static bool shouldUseTabletLayout({
    required double width,
    required double height,
  }) {
    return width >= ResponsiveBreakpoints.tabletMinWidth && width > height;
  }

  /// Returns `true` when the device is wide enough AND in landscape
  /// orientation, i.e. the dual-pane tablet layout should be rendered.
  static bool useTabletLayout(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    return shouldUseTabletLayout(width: size.width, height: size.height);
  }

  /// Shortcut: returns `true` when the phone (single-column) layout should be
  /// used.  Covers both phones and portrait tablets.
  static bool usePhoneLayout(BuildContext context) =>
      !useTabletLayout(context);

  /// Expanded sidebar width, clamped to a reasonable fraction of the screen
  /// so the sidebar never dominates very wide displays.
  static double sidebarExpandedWidth(BuildContext context) {
    final screenWidth = MediaQuery.sizeOf(context).width;
    return (screenWidth * 0.24).clamp(300.0, 360.0);
  }

  /// Collapsed icon-rail width.  Currently a fixed constant; kept as a method
  /// for future per-device customisation.
  static double sidebarCollapsedWidth(BuildContext context) =>
      ResponsiveBreakpoints.tabletSidebarCollapsedWidth;
}
