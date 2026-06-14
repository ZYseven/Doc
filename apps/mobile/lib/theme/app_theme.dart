import 'package:flutter/material.dart';
import 'app_colors.dart';
import 'theme_tokens.dart';

class AppTheme {
  AppTheme._();

  static ThemeData dark({Color accentColor = AppColors.purple}) {
    final tokens = DocThemeTokens.dark(accentColor: accentColor);
    final colorScheme = ColorScheme.dark(
      primary: accentColor,
      surface: tokens.surface,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: tokens.pageBg,
      extensions: [tokens],
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
        },
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        titleTextStyle: TextStyle(
          color: tokens.textPrimary,
          fontSize: 20,
          fontWeight: FontWeight.w600,
        ),
        iconTheme: IconThemeData(color: tokens.textPrimary),
      ),
      dividerTheme: DividerThemeData(
        color: tokens.border,
        thickness: 1,
      ),
      cardTheme: CardThemeData(
        color: tokens.surfaceElevated,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: tokens.border),
        ),
      ),
    );
  }

  static ThemeData light({Color accentColor = AppColors.purple}) {
    final tokens = DocThemeTokens.light(accentColor: accentColor);
    final colorScheme = ColorScheme.light(
      primary: accentColor,
      surface: tokens.surface,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: tokens.pageBg,
      extensions: [tokens],
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
        },
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        titleTextStyle: TextStyle(
          color: tokens.textPrimary,
          fontSize: 20,
          fontWeight: FontWeight.w600,
        ),
        iconTheme: IconThemeData(color: tokens.textPrimary),
      ),
      dividerTheme: DividerThemeData(
        color: tokens.border,
        thickness: 1,
      ),
      cardTheme: CardThemeData(
        color: tokens.surfaceElevated,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: BorderSide(color: tokens.border),
        ),
      ),
    );
  }
}
