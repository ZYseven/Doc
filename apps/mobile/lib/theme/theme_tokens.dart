import 'package:flutter/material.dart';

@immutable
class DocThemeTokens extends ThemeExtension<DocThemeTokens> {
  final Color pageBg;
  final Color surface;
  final Color surfaceElevated;
  final Color glass;
  final Color border;
  final Color textPrimary;
  final Color textSecondary;
  final Color textMuted;
  final Color accent;
  final Color accentSoft;
  final Color accentBorder;
  final Color drawerBg;
  final Color searchBg;
  final Color hoverBg;
  final Color overlayBg;

  const DocThemeTokens({
    required this.pageBg,
    required this.surface,
    required this.surfaceElevated,
    required this.glass,
    required this.border,
    required this.textPrimary,
    required this.textSecondary,
    required this.textMuted,
    required this.accent,
    required this.accentSoft,
    required this.accentBorder,
    required this.drawerBg,
    required this.searchBg,
    required this.hoverBg,
    required this.overlayBg,
  });

  factory DocThemeTokens.dark({Color accentColor = const Color(0xFFA970FF)}) {
    return DocThemeTokens(
      pageBg: const Color(0xFF111113),
      surface: const Color(0xFF1A1A1D),
      surfaceElevated: const Color(0xFF202024),
      glass: const Color(0x882A2A2A),
      border: const Color(0xFF303036),
      textPrimary: const Color(0xFFEDEDEF),
      textSecondary: const Color(0xFFB8B8C0),
      textMuted: const Color(0xFF7D7D88),
      accent: accentColor,
      accentSoft: accentColor.withValues(alpha: 0.12),
      accentBorder: accentColor.withValues(alpha: 0.30),
      drawerBg: const Color(0xFF111113),
      searchBg: const Color(0xFF1A1A1D),
      hoverBg: const Color(0x14FFFFFF),
      overlayBg: const Color(0x80000000),
    );
  }

  factory DocThemeTokens.light({Color accentColor = const Color(0xFFA970FF)}) {
    return DocThemeTokens(
      pageBg: const Color(0xFFFAFAFA),
      surface: const Color(0xFFFFFFFF),
      surfaceElevated: const Color(0xFFFFFFFF),
      glass: const Color(0xCCFFFFFF),
      border: const Color(0xFFE2E2E7),
      textPrimary: const Color(0xFF1F1F23),
      textSecondary: const Color(0xFF5F5F66),
      textMuted: const Color(0xFF8E8E96),
      accent: accentColor,
      accentSoft: accentColor.withValues(alpha: 0.08),
      accentBorder: accentColor.withValues(alpha: 0.25),
      drawerBg: const Color(0xFFFFFFFF),
      searchBg: const Color(0xFFF1F1F4),
      hoverBg: const Color(0x0A000000),
      overlayBg: const Color(0x40000000),
    );
  }

  @override
  DocThemeTokens copyWith({
    Color? pageBg,
    Color? surface,
    Color? surfaceElevated,
    Color? glass,
    Color? border,
    Color? textPrimary,
    Color? textSecondary,
    Color? textMuted,
    Color? accent,
    Color? accentSoft,
    Color? accentBorder,
    Color? drawerBg,
    Color? searchBg,
    Color? hoverBg,
    Color? overlayBg,
  }) {
    return DocThemeTokens(
      pageBg: pageBg ?? this.pageBg,
      surface: surface ?? this.surface,
      surfaceElevated: surfaceElevated ?? this.surfaceElevated,
      glass: glass ?? this.glass,
      border: border ?? this.border,
      textPrimary: textPrimary ?? this.textPrimary,
      textSecondary: textSecondary ?? this.textSecondary,
      textMuted: textMuted ?? this.textMuted,
      accent: accent ?? this.accent,
      accentSoft: accentSoft ?? this.accentSoft,
      accentBorder: accentBorder ?? this.accentBorder,
      drawerBg: drawerBg ?? this.drawerBg,
      searchBg: searchBg ?? this.searchBg,
      hoverBg: hoverBg ?? this.hoverBg,
      overlayBg: overlayBg ?? this.overlayBg,
    );
  }

  @override
  DocThemeTokens lerp(DocThemeTokens? other, double t) {
    if (other is! DocThemeTokens) return this;
    return DocThemeTokens(
      pageBg: Color.lerp(pageBg, other.pageBg, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceElevated: Color.lerp(surfaceElevated, other.surfaceElevated, t)!,
      glass: Color.lerp(glass, other.glass, t)!,
      border: Color.lerp(border, other.border, t)!,
      textPrimary: Color.lerp(textPrimary, other.textPrimary, t)!,
      textSecondary: Color.lerp(textSecondary, other.textSecondary, t)!,
      textMuted: Color.lerp(textMuted, other.textMuted, t)!,
      accent: Color.lerp(accent, other.accent, t)!,
      accentSoft: Color.lerp(accentSoft, other.accentSoft, t)!,
      accentBorder: Color.lerp(accentBorder, other.accentBorder, t)!,
      drawerBg: Color.lerp(drawerBg, other.drawerBg, t)!,
      searchBg: Color.lerp(searchBg, other.searchBg, t)!,
      hoverBg: Color.lerp(hoverBg, other.hoverBg, t)!,
      overlayBg: Color.lerp(overlayBg, other.overlayBg, t)!,
    );
  }
}
