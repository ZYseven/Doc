import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'app_colors.dart';
import '../data/providers.dart';
import '../data/repositories/settings_repository.dart';

enum AppThemeMode { system, light, dark }

class ThemeState {
  final AppThemeMode mode;
  final Color accentColor;
  final bool isLoaded;

  const ThemeState({
    this.mode = AppThemeMode.system,
    this.accentColor = AppColors.purple,
    this.isLoaded = false,
  });

  ThemeState copyWith({
    AppThemeMode? mode,
    Color? accentColor,
    bool? isLoaded,
  }) {
    return ThemeState(
      mode: mode ?? this.mode,
      accentColor: accentColor ?? this.accentColor,
      isLoaded: isLoaded ?? this.isLoaded,
    );
  }

  ThemeMode get materialThemeMode {
    switch (mode) {
      case AppThemeMode.system:
        return ThemeMode.system;
      case AppThemeMode.light:
        return ThemeMode.light;
      case AppThemeMode.dark:
        return ThemeMode.dark;
    }
  }
}

class ThemeController extends StateNotifier<ThemeState> {
  final SettingsRepository _settings;
  static const _accentColors = [
    AppColors.purple, AppColors.blue, AppColors.green,
    AppColors.orange, AppColors.pink, AppColors.cyan,
  ];

  ThemeController(this._settings) : super(const ThemeState()) {
    _load();
  }

  Future<void> _load() async {
    final settings = await _settings.loadSettings();
    state = state.copyWith(
      mode: settings.themeMode,
      accentColor: _accentColors[settings.accentColorIndex.clamp(0, _accentColors.length - 1)],
      isLoaded: true,
    );
  }

  void setMode(AppThemeMode mode) {
    state = state.copyWith(mode: mode);
    _settings.setThemeMode(mode);
  }

  void setAccentColor(Color color) {
    state = state.copyWith(accentColor: color);
    final idx = _accentColors.indexWhere((c) => c.toARGB32() == color.toARGB32());
    _settings.setAccentColorIndex(idx >= 0 ? idx : 0);
  }
}

final themeControllerProvider = StateNotifierProvider<ThemeController, ThemeState>((ref) {
  return ThemeController(ref.read(settingsRepositoryProvider));
});
