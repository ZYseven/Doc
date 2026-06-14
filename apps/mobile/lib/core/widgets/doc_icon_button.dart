import 'dart:ui';
import 'package:flutter/material.dart';
import '../../theme/theme_tokens.dart';
import '../constants/ui_performance_config.dart';

class DocIconButton extends StatefulWidget {
  final IconData icon;
  final VoidCallback? onTap;
  final double size;
  final Color? iconColor;

  const DocIconButton({
    super.key,
    required this.icon,
    this.onTap,
    this.size = 44,
    this.iconColor,
  });

  @override
  State<DocIconButton> createState() => _DocIconButtonState();
}

class _DocIconButtonState extends State<DocIconButton>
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

    final button = Container(
      width: widget.size,
      height: widget.size,
      decoration: BoxDecoration(
        color: tokens.glass,
        shape: BoxShape.circle,
        border: Border.all(color: tokens.border),
      ),
      child: Icon(
        widget.icon,
        color: widget.iconColor ?? tokens.textPrimary,
        size: widget.size * 0.45,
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
        child: ClipOval(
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
