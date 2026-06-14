import 'dart:ui';
import 'package:flutter/material.dart';
import '../../theme/theme_tokens.dart';
import '../../core/constants/ui_performance_config.dart';

class GlassCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final double borderRadius;
  final bool enableBlur;
  final double? blurSigma;
  final Color? color;

  const GlassCard({
    super.key,
    required this.child,
    this.padding,
    this.borderRadius = 20,
    this.enableBlur = false,
    this.blurSigma,
    this.color,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final sigma = blurSigma ?? UiPerformanceConfig.lightBlurSigma;

    if (!enableBlur || !UiPerformanceConfig.enableHeavyBlur) {
      return Container(
        padding: padding ?? const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: color ?? tokens.glass,
          borderRadius: BorderRadius.circular(borderRadius),
          border: Border.all(color: tokens.border),
        ),
        child: child,
      );
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(borderRadius),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: sigma, sigmaY: sigma),
        child: Container(
          padding: padding ?? const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: color ?? tokens.glass,
            borderRadius: BorderRadius.circular(borderRadius),
            border: Border.all(color: tokens.border),
          ),
          child: child,
        ),
      ),
    );
  }
}
