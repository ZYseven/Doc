import 'dart:ui';
import 'package:flutter/material.dart';
import '../../theme/theme_tokens.dart';
import '../constants/ui_performance_config.dart';

class FloatingPillButton extends StatefulWidget {
  final IconData icon;
  final String? label;
  final VoidCallback? onTap;
  final double height;
  final EdgeInsetsGeometry? padding;
  final bool showLabel;

  const FloatingPillButton({
    super.key,
    required this.icon,
    this.label,
    this.onTap,
    this.height = 56,
    this.padding,
    this.showLabel = false,
  });

  @override
  State<FloatingPillButton> createState() => _FloatingPillButtonState();
}

class _FloatingPillButtonState extends State<FloatingPillButton>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _scaleAnimation;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 100),
    );
    _scaleAnimation = Tween<double>(begin: 1, end: 0.96).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeInOut),
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final label = widget.showLabel ? widget.label : null;

    final button = Container(
      height: widget.height,
      padding: widget.padding ?? const EdgeInsets.symmetric(horizontal: 20),
      decoration: BoxDecoration(
        color: tokens.glass,
        borderRadius: BorderRadius.circular(widget.height / 2),
        border: Border.all(color: tokens.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(widget.icon, color: tokens.textPrimary, size: 22),
          if (label != null) ...[
            const SizedBox(width: 8),
            Text(
              label,
              style: TextStyle(
                color: tokens.textPrimary,
                fontSize: 15,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ],
      ),
    );

    return GestureDetector(
      onTapDown: (_) => _controller.forward(),
      onTapUp: (_) {
        _controller.reverse();
        widget.onTap?.call();
      },
      onTapCancel: () => _controller.reverse(),
      child: ScaleTransition(
        scale: _scaleAnimation,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(widget.height / 2),
          child: UiPerformanceConfig.enableHeavyBlur
              ? BackdropFilter(
                  filter: ImageFilter.blur(
                    sigmaX: UiPerformanceConfig.capsuleBlurSigma,
                    sigmaY: UiPerformanceConfig.capsuleBlurSigma,
                  ),
                  child: button,
                )
              : button,
        ),
      ),
    );
  }
}
