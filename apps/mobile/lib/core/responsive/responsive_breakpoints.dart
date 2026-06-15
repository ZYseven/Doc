/// Canonical breakpoint constants for responsive layout decisions.
/// All layout-switching code should reference these constants, never hardcode
/// magic numbers.
class ResponsiveBreakpoints {
  ResponsiveBreakpoints._();

  /// Minimum width (in logical pixels) at which the tablet dual-pane layout
  /// becomes eligible. The final decision also requires landscape orientation
  /// (width > height).
  ///
  /// Chosen to include the majority of Android tablets in landscape (3:2,
  /// 16:10, etc.) while excluding phablets and phones in landscape.
  static const double tabletMinWidth = 840.0;

  /// Expanded sidebar width in logical pixels for the tablet layout.
  static const double tabletSidebarExpandedWidth = 320.0;

  /// Collapsed icon-rail width in logical pixels for the tablet layout.
  static const double tabletSidebarCollapsedWidth = 72.0;

  /// Maximum content width in logical pixels for the document area in tablet
  /// layout. Content is centred within this constraint for comfortable reading.
  static const double tabletMaxContentWidth = 920.0;
}
