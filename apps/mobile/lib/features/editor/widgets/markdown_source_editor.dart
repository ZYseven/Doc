import 'package:flutter/material.dart';
import '../../../theme/theme_tokens.dart';

class MarkdownSourceEditor extends StatelessWidget {
  final TextEditingController controller;
  final ValueChanged<String>? onChanged;
  final double fontSize;
  final bool monospace;
  final ScrollController? scrollController;

  /// Dynamic side padding so the scroll view fills the parent but the text
  /// stays within [maxContentWidth].  Tablet layout passes a calculated
  /// value; phone layout uses 0.
  final double sideInset;

  /// Fixed vertical padding above the first line (clears the floating top bar).
  final double topPadding;

  /// Fixed vertical padding below the last line.
  final double bottomPadding;

  const MarkdownSourceEditor({
    super.key,
    required this.controller,
    this.onChanged,
    this.fontSize = 18,
    this.monospace = false,
    this.scrollController,
    this.sideInset = 0,
    this.topPadding = 0,
    this.bottomPadding = 24,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    // SafeArea adds status-bar clearance only when an outer widget hasn't
    // already consumed it (phone: +24dp; tablet: outer SafeArea already ate
    // it, so +0).  The SizedBox clears just the floating EditorTopBar (60dp).
    // contentPadding is small (8 px) so the TextField fills the viewport
    // edge-to-edge with no visible dark bars.
    return SafeArea(
      bottom: false,
      child: Column(
        children: [
          SizedBox(height: topPadding),
          Expanded(
          child: TextField(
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
              contentPadding: EdgeInsets.fromLTRB(
                20 + sideInset, 0, 20 + sideInset, 0,
              ),
            ),
            ),
          ),
        ],
      ),
    );
  }
}
