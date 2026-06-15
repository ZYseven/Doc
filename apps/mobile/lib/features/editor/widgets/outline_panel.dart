import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/markdown/markdown_outline.dart';
import '../../../theme/theme_tokens.dart';
import '../editor_controller.dart';

/// Displays a navigable outline extracted from the current markdown document.
///
/// Watches [editorControllerProvider] for content changes and re-parses
/// headings automatically.  Tapping a heading fires [onItemTap] so the
/// parent can scroll the document to the approximate position.
class OutlinePanel extends ConsumerWidget {
  /// Called when the user taps a heading item.
  final void Function(MarkdownOutlineItem item)? onItemTap;

  const OutlinePanel({super.key, this.onItemTap});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final editorState = ref.watch(editorControllerProvider);
    final items = MarkdownOutlineParser.parse(editorState.content);

    if (items.isEmpty) {
      return _EmptyOutline(tokens: tokens);
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(28, 12, 28, 8),
          child: Row(
            children: [
              Text(
                '大纲',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: tokens.textSecondary,
                ),
              ),
              const Spacer(),
              Text(
                '${items.length} 个标题',
                style: TextStyle(fontSize: 13, color: tokens.textMuted),
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            itemCount: items.length,
            itemBuilder: (context, index) =>
                _OutlineItemTile(item: items[index], onTap: onItemTap),
          ),
        ),
      ],
    );
  }
}

class _OutlineItemTile extends StatelessWidget {
  final MarkdownOutlineItem item;
  final void Function(MarkdownOutlineItem item)? onTap;

  const _OutlineItemTile({required this.item, this.onTap});

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    // Visual properties per heading level.
    final indent = (item.level - 1) * 16.0;
    final fontSize = item.level == 1 ? 16.0 : (item.level == 2 ? 14.0 : 13.0);
    final fontWeight = item.level == 1 ? FontWeight.w600 : FontWeight.w400;
    final color = item.level <= 2 ? tokens.textPrimary : tokens.textMuted;

    return GestureDetector(
      onTap: onTap != null ? () => onTap!(item) : null,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 120),
        margin: const EdgeInsets.symmetric(vertical: 1),
        padding: EdgeInsets.only(left: 16 + indent, right: 14, top: 12, bottom: 12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
        ),
        child: Text(
          item.title,
          style: TextStyle(
            fontSize: fontSize,
            fontWeight: fontWeight,
            color: color,
            height: 1.35,
          ),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    );
  }
}

class _EmptyOutline extends StatelessWidget {
  final DocThemeTokens tokens;
  const _EmptyOutline({required this.tokens});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.list_alt_rounded, size: 40, color: tokens.textMuted),
            const SizedBox(height: 12),
            Text(
              '当前文档暂无大纲',
              style: TextStyle(
                color: tokens.textSecondary,
                fontSize: 16,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              '使用 #、##、### 创建标题',
              style: TextStyle(color: tokens.textMuted, fontSize: 13),
            ),
          ],
        ),
      ),
    );
  }
}
