/// A single heading entry extracted from markdown source.
class MarkdownOutlineItem {
  /// Heading level (1–6, corresponding to h1 through h6).
  final int level;

  /// Heading text, trimmed.
  final String title;

  /// 0-based line index in the original content string.
  final int line;

  const MarkdownOutlineItem({
    required this.level,
    required this.title,
    required this.line,
  });
}

/// Stateless heading extractor for markdown content.
///
/// Usage:
/// ```dart
/// final outline = MarkdownOutlineParser.parse(content);
/// final totalLines = MarkdownOutlineParser.lineCount(content);
/// ```
class MarkdownOutlineParser {
  MarkdownOutlineParser._();

  /// Matches an ATX heading with optional leading whitespace (0–3 spaces),
  /// 1–6 `#` characters, a space, heading text, and optional trailing `#`.
  ///
  /// Examples:
  /// - `# Title`        → `#`, `Title`
  /// - `  ## Sub ##`    → `##`, `Sub`
  /// - `### Item`       → `###`, `Item`
  ///
  /// Non-matches:
  /// - `#tag`           — no space after `#`
  /// - `    #### x`     — 4 leading spaces (indented code block)
  static final RegExp _headingRegex =
      RegExp(r'^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$');

  /// Returns every h1–h3 heading in [content], preserving their original order
  /// and line index.  Headings inside fenced code blocks (``` or ~~~) are
  /// ignored.  Empty titles and indented-code-block headings (≥4 spaces) are
  /// skipped.
  static List<MarkdownOutlineItem> parse(String content) {
    final results = <MarkdownOutlineItem>[];
    final lines = content.split('\n');
    bool inCodeBlock = false;
    String? codeFenceChar; // tracks ``` or ~~~

    for (int i = 0; i < lines.length; i++) {
      final trimmed = lines[i].trimLeft();

      // Toggle code-block state on ``` or ~~~ fences.
      // Supports language annotations (e.g. ```dart, ~~~js).
      if (codeFenceChar == null) {
        if (trimmed.startsWith('```')) {
          inCodeBlock = !inCodeBlock;
          if (inCodeBlock) codeFenceChar = '```';
          continue;
        }
        if (trimmed.startsWith('~~~')) {
          inCodeBlock = !inCodeBlock;
          if (inCodeBlock) codeFenceChar = '~~~';
          continue;
        }
      } else {
        // Inside a code block — look for the matching closing fence.
        if (trimmed.startsWith(codeFenceChar)) {
          inCodeBlock = false;
          codeFenceChar = null;
        }
        continue;
      }
      if (inCodeBlock) continue;

      final match = _headingRegex.firstMatch(lines[i]);
      if (match == null) continue;

      final title = match.group(2)!.trim();
      if (title.isEmpty) continue;

      final level = match.group(1)!.length;
      if (level > 3) continue; // only h1–h3 for MVP display

      results.add(MarkdownOutlineItem(
        level: level,
        title: title,
        line: i,
      ));
    }
    return results;
  }

  /// Returns the total number of lines, incremented by one so callers never
  /// divide by zero when computing scroll ratios.
  static int lineCount(String content) {
    return content.split('\n').length + 1;
  }
}
