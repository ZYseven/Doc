import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import '../../../theme/theme_tokens.dart';
import '../../../core/utils/code_syntax_highlighter.dart';
import 'markdown/code_block_widget.dart';
import 'no_scrollbar_behavior.dart';

class MarkdownPreview extends StatelessWidget {
  final String content;
  final double fontSize;
  final ScrollController? scrollController;

  /// Dynamic side padding so the scroll view fills the parent but the text
  /// stays within [maxContentWidth].  Tablet layout passes a calculated
  /// value; phone layout uses 0.
  final double sideInset;

  /// Fixed vertical padding above the first line (clears the floating top bar).
  final double topPadding;

  /// Fixed vertical padding below the last line.
  final double bottomPadding;

  const MarkdownPreview({
    super.key,
    required this.content,
    this.fontSize = 18,
    this.scrollController,
    this.sideInset = 0,
    this.topPadding = 84,
    this.bottomPadding = 24,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final base = fontSize.toDouble();
    final codeFontSize = math.max(13.5, base - 2);

    // Markdown-local colors — does NOT mutate global tokens
    final inlineCodeBg = isDark ? const Color(0xFF242428) : const Color(0xFFECECEF);
    final inlineCodeFg = isDark ? const Color(0xFFD2A8FF) : const Color(0xFFA626A4);
    final tableBorder = isDark ? const Color(0xFF303036) : const Color(0xFFE6E6EA);
    final tableHeaderBg = isDark ? const Color(0xFF1E1E22) : const Color(0xFFF4F4F5);
    final tableCellFg = isDark ? const Color(0xFFDADAE0) : const Color(0xFF2A2A2F);
    final tableHeaderFg = isDark ? const Color(0xFFF0F0F2) : const Color(0xFF1F1F23);

    return ListView(
      controller: scrollController,
      physics: const ClampingScrollPhysics(),
      padding: EdgeInsets.only(
        top: topPadding,
        bottom: bottomPadding,
        left: sideInset,
        right: sideInset,
      ),
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24),
          child: MarkdownBody(
            data: content.isEmpty ? '*开始写作...*' : content,
            selectable: true,
            syntaxHighlighter: DocSyntaxHighlighter(isDark: isDark),
            builders: {
              'h1': _buildHeading(1, base, tokens),
              'h2': _buildHeading(2, base, tokens),
              'h3': _buildHeading(3, base, tokens),
              'pre': _buildCodeBlock(isDark, codeFontSize),
              'table': _buildTable(context, base, tableBorder, tableHeaderBg, tableCellFg, tableHeaderFg),
            },
            styleSheet: MarkdownStyleSheet(
              // ── Headings ──
              h1: TextStyle(fontSize: base + 12, height: 1.25, fontWeight: FontWeight.w700, color: tokens.textPrimary),
              h2: TextStyle(fontSize: base + 8, height: 1.3, fontWeight: FontWeight.w700, color: tokens.textPrimary),
              h3: TextStyle(fontSize: base + 5, height: 1.3, fontWeight: FontWeight.w600, color: tokens.textPrimary),
              h1Padding: const EdgeInsets.only(top: 30, bottom: 16),
              h2Padding: const EdgeInsets.only(top: 28, bottom: 12),
              h3Padding: const EdgeInsets.only(top: 22, bottom: 10),
              // ── Paragraph ──
              p: TextStyle(fontSize: base, height: 1.68, color: tokens.textPrimary),
              pPadding: const EdgeInsets.only(bottom: 12),
              // ── Inline styles ──
              strong: TextStyle(fontWeight: FontWeight.w700, color: tokens.textPrimary),
              em: TextStyle(fontStyle: FontStyle.italic, color: tokens.textPrimary),
              del: TextStyle(decoration: TextDecoration.lineThrough, color: tokens.textMuted),
              // ── Inline code — capsule ──
              code: TextStyle(
                fontSize: base - 1,
                fontFamily: 'monospace',
                color: inlineCodeFg,
                backgroundColor: inlineCodeBg,
              ),
              // ── Blockquote ──
              blockquote: TextStyle(fontSize: base, height: 1.65, color: tokens.textSecondary),
              blockquoteDecoration: BoxDecoration(
                color: tokens.accentSoft,
                border: Border(left: BorderSide(color: tokens.accent.withValues(alpha: 0.5), width: 3)),
                borderRadius: const BorderRadius.only(topRight: Radius.circular(8), bottomRight: Radius.circular(8)),
              ),
              blockquotePadding: const EdgeInsets.only(left: 14, top: 12, bottom: 12, right: 16),
              // ── Lists ──
              listBullet: TextStyle(fontSize: base, color: tokens.textSecondary),
              listIndent: 20,
              // ── Horizontal rule ──
              horizontalRuleDecoration: BoxDecoration(
                border: Border(top: BorderSide(color: tokens.border, width: 1)),
              ),
              // ── Link ──
              a: TextStyle(color: tokens.accent, decoration: TextDecoration.underline),
              // ── Checkbox ──
              checkbox: TextStyle(color: tokens.accent, fontSize: base),
              // ── Image ──
              img: TextStyle(fontSize: base, color: tokens.textMuted),
              // ── Code block fallback (not used; custom pre builder takes over) ──
              codeblockDecoration: const BoxDecoration(),
              codeblockPadding: EdgeInsets.zero,
              // ── Table fallback ──
              tableBorder: TableBorder.all(color: tableBorder),
              tableHead: TextStyle(fontSize: base - 2, fontWeight: FontWeight.w600, color: tableHeaderFg),
              tableBody: TextStyle(fontSize: base - 2, color: tableCellFg),
              tableCellsPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              tableColumnWidth: const IntrinsicColumnWidth(),
            ),
          ),
        ),
      ],
    );
  }

  MarkdownElementBuilder _buildHeading(int level, double base, DocThemeTokens tokens) {
    return _HeadingBuilder(level: level, base: base, tokens: tokens);
  }

  MarkdownElementBuilder _buildCodeBlock(bool isDark, double codeFontSize) {
    return _CodeBlockElementBuilder(isDark: isDark, fontSize: codeFontSize);
  }

  MarkdownElementBuilder _buildTable(
    BuildContext context, double base, Color borderColor,
    Color headerBg, Color cellFg, Color headerFg,
  ) {
    return _TableElementBuilder(
      context: context, base: base, borderColor: borderColor,
      headerBg: headerBg, cellFg: cellFg, headerFg: headerFg,
    );
  }
}

// ── Heading builder — ensures consistent heading rendering ──

class _HeadingBuilder extends MarkdownElementBuilder {
  final int level;
  final double base;
  final DocThemeTokens tokens;

  _HeadingBuilder({required this.level, required this.base, required this.tokens});

  @override
  Widget? visitElementAfter(element, TextStyle? preferredStyle) {
    final text = (element.textContent as String?)?.trim() ?? '';
    if (text.isEmpty) return const SizedBox.shrink();

    final Map<int, _HeadingStyle> styles = {
      1: _HeadingStyle(fontSize: base + 12, height: 1.25, weight: FontWeight.w700, top: 30, bottom: 16),
      2: _HeadingStyle(fontSize: base + 8, height: 1.3, weight: FontWeight.w700, top: 28, bottom: 12),
      3: _HeadingStyle(fontSize: base + 5, height: 1.3, weight: FontWeight.w600, top: 22, bottom: 10),
    };
    final s = styles[level]!;
    final isH2 = level == 2;

    return Padding(
      padding: EdgeInsets.only(top: s.top, bottom: s.bottom),
      child: isH2
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                SelectableText(
                  text,
                  style: TextStyle(
                    fontSize: s.fontSize,
                    height: s.height,
                    fontWeight: s.weight,
                    color: tokens.textPrimary,
                  ),
                ),
                const SizedBox(height: 4),
                Divider(height: 1, thickness: 0.5, color: tokens.border.withValues(alpha: 0.4)),
              ],
            )
          : SelectableText(
              text,
              style: TextStyle(
                fontSize: s.fontSize,
                height: s.height,
                fontWeight: s.weight,
                color: tokens.textPrimary,
              ),
            ),
    );
  }
}

class _HeadingStyle {
  final double fontSize;
  final double height;
  final FontWeight weight;
  final double top;
  final double bottom;
  const _HeadingStyle({
    required this.fontSize, required this.height, required this.weight,
    required this.top, required this.bottom,
  });
}

// ── Code block builder ──

class _CodeBlockElementBuilder extends MarkdownElementBuilder {
  final bool isDark;
  final double fontSize;
  _CodeBlockElementBuilder({required this.isDark, required this.fontSize});

  @override
  Widget? visitElementAfter(element, TextStyle? preferredStyle) {
    final children = element.children as List?;
    final codeElement = children?.firstWhere((c) => c.tag == 'code', orElse: () => element);
    final codeChildren = codeElement?.children as List?;
    var code = (codeChildren != null && codeChildren.isNotEmpty)
        ? codeChildren.map((c) => '${c.textContent}').join()
        : '';
    // Trim trailing blank lines but keep leading whitespace
    code = code.replaceAll(RegExp(r'\n{2,}$'), '\n').trimRight();

    String? language;
    final attrs = codeElement?.attributes as Map<String, String>?;
    if (attrs != null && attrs.containsKey('class')) {
      final classes = attrs['class']?.split(' ') ?? [];
      for (final c in classes) {
        if (c.startsWith('language-')) { language = c.substring(9); break; }
      }
    }

    final highlighted = DocSyntaxHighlighter(isDark: isDark).format(code);
    return CodeBlockWidget(
      code: code, language: language,
      highlightedSpan: highlighted, isDark: isDark, fontSize: fontSize,
    );
  }
}

// ── Table builder ──

class _TableElementBuilder extends MarkdownElementBuilder {
  final BuildContext context;
  final double base;
  final Color borderColor;
  final Color headerBg;
  final Color cellFg;
  final Color headerFg;

  _TableElementBuilder({
    required this.context, required this.base,
    required this.borderColor, required this.headerBg,
    required this.cellFg, required this.headerFg,
  });

  @override
  Widget? visitElementAfter(element, TextStyle? preferredStyle) {
    final rows = element.children as List?;
    if (rows == null || rows.isEmpty) return const SizedBox.shrink();

    final availableWidth = MediaQuery.of(context).size.width - 48;

    // Extract cell texts
    final List<List<String>> cellData = [];
    int maxCols = 0;
    for (final row in rows) {
      final cells = (row.children as List?) ?? [];
      final texts = cells.map<String>((cell) =>
          ((cell.children as List?)?.map((c) => '${c.textContent}').join() ?? '')).toList();
      cellData.add(texts);
      if (texts.length > maxCols) maxCols = texts.length;
    }
    if (maxCols == 0) return const SizedBox.shrink();

    // Normalize columns
    for (final row in cellData) {
      while (row.length < maxCols) { row.add(''); }
    }

    final minColWidth = maxCols <= 3 ? 140.0 : 116.0;
    final tableWidth = math.max(availableWidth, maxCols * minColWidth);
    final cellFontSize = math.max(13.5, base - 2);

    return Container(
      margin: const EdgeInsets.symmetric(vertical: 12),
      decoration: BoxDecoration(
        border: Border.all(color: borderColor, width: 0.5),
        borderRadius: BorderRadius.circular(8),
      ),
      clipBehavior: Clip.antiAlias,
      child: ScrollConfiguration(
        behavior: const NoScrollbarScrollBehavior(),
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          primary: false,
          physics: const ClampingScrollPhysics(),
          child: SizedBox(
            width: tableWidth,
            child: Table(
            columnWidths: {
              for (int i = 0; i < maxCols; i++) i: FixedColumnWidth(minColWidth),
            },
            border: TableBorder(
              horizontalInside: BorderSide(color: borderColor, width: 0.5),
            ),
            children: [
              for (int i = 0; i < cellData.length; i++)
                TableRow(
                  decoration: i == 0 ? BoxDecoration(color: headerBg) : null,
                  children: cellData[i]
                      .map<Widget>((text) => TableCell(
                            child: Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                              child: Text(
                                text,
                                maxLines: 3,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: cellFontSize,
                                  height: 1.4,
                                  fontWeight: i == 0 ? FontWeight.w600 : FontWeight.w400,
                                  color: i == 0 ? headerFg : cellFg,
                                ),
                              ),
                            ),
                          ))
                      .toList(),
                ),
            ],
          ),
        ),
      ),
      ),
    );
  }
}
