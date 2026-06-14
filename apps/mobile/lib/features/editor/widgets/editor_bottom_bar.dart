import 'dart:ui';
import 'package:flutter/material.dart';
import '../../../theme/theme_tokens.dart';
import '../../../core/constants/ui_performance_config.dart';

class EditorBottomBar extends StatelessWidget {
  final bool isSourceMode;
  final VoidCallback? onToggleMode;
  final VoidCallback? onSave;
  final VoidCallback? onNew;

  const EditorBottomBar({
    super.key,
    this.isSourceMode = false,
    this.onToggleMode,
    this.onSave,
    this.onNew,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    final bar = Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: tokens.glass,
        borderRadius: BorderRadius.circular(32),
        border: Border.all(color: tokens.border),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
        children: [
          _BarIcon(
            icon: Icons.add_rounded,
            tokens: tokens,
            onTap: onNew,
          ),
          _BarIcon(
            icon: isSourceMode ? Icons.visibility_rounded : Icons.edit_rounded,
            tokens: tokens,
            isActive: isSourceMode,
            onTap: onToggleMode,
          ),
          _BarIcon(
            icon: Icons.more_horiz_rounded,
            tokens: tokens,
          ),
        ],
      ),
    );

    return Center(
      child: FractionallySizedBox(
        widthFactor: 0.4,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(32),
          child: UiPerformanceConfig.enableHeavyBlur
              ? BackdropFilter(
                  filter: ImageFilter.blur(
                    sigmaX: UiPerformanceConfig.capsuleBlurSigma,
                    sigmaY: UiPerformanceConfig.capsuleBlurSigma,
                  ),
                  child: bar,
                )
              : bar,
        ),
      ),
    );
  }
}

class _BarIcon extends StatelessWidget {
  final IconData icon;
  final DocThemeTokens tokens;
  final bool isActive;
  final VoidCallback? onTap;

  const _BarIcon({
    required this.icon,
    required this.tokens,
    this.isActive = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Icon(
        icon,
        color: isActive ? tokens.accent : tokens.textSecondary,
        size: 24,
      ),
    );
  }
}
