import 'package:flutter/material.dart';
import '../../../theme/theme_tokens.dart';
import '../../../theme/theme_controller.dart';

class ThemeModeSelector extends StatelessWidget {
  final AppThemeMode currentMode;
  final ValueChanged<AppThemeMode> onChanged;

  const ThemeModeSelector({
    super.key,
    required this.currentMode,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final modes = [
      (AppThemeMode.dark, Icons.dark_mode_rounded, '深色'),
      (AppThemeMode.light, Icons.light_mode_rounded, '浅色'),
      (AppThemeMode.system, Icons.brightness_auto_rounded, '跟随系统'),
    ];

    return Row(
      children: modes.map((mode) {
        final isSelected = currentMode == mode.$1;
        return Expanded(
          child: GestureDetector(
            onTap: () => onChanged(mode.$1),
            child: Container(
              margin: const EdgeInsets.symmetric(horizontal: 4),
              padding: const EdgeInsets.symmetric(vertical: 16),
              decoration: BoxDecoration(
                color: isSelected ? tokens.accentSoft : tokens.surfaceElevated,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: isSelected ? tokens.accentBorder : tokens.border,
                ),
              ),
              child: Column(
                children: [
                  Icon(
                    mode.$2,
                    color: isSelected ? tokens.accent : tokens.textSecondary,
                    size: 24,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    mode.$3,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: isSelected ? tokens.accent : tokens.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      }).toList(),
    );
  }
}
