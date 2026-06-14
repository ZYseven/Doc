import 'package:flutter/material.dart';
import '../../../theme/theme_tokens.dart';

class MarkdownSourceEditor extends StatelessWidget {
  final TextEditingController controller;
  final ValueChanged<String>? onChanged;
  final double fontSize;
  final bool monospace;
  final ScrollController? scrollController;

  const MarkdownSourceEditor({
    super.key,
    required this.controller,
    this.onChanged,
    this.fontSize = 18,
    this.monospace = false,
    this.scrollController,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    return TextField(
      scrollController: scrollController,
      controller: controller,
      maxLines: null,
      expands: true,
      keyboardType: TextInputType.multiline,
      textInputAction: TextInputAction.newline,
      enableInteractiveSelection: true,
      scrollPadding: EdgeInsets.zero,
      onChanged: onChanged,
      style: TextStyle(
        fontSize: fontSize.toDouble(),
        fontFamily: monospace ? 'monospace' : null,
        height: 1.6,
        color: tokens.textPrimary,
      ),
      cursorColor: tokens.accent,
      decoration: InputDecoration(
        border: InputBorder.none,
        hintText: '开始写作...',
        hintStyle: TextStyle(color: tokens.textMuted),
        isCollapsed: true,
        contentPadding: const EdgeInsets.fromLTRB(20, 96, 20, 160),
      ),
    );
  }
}
