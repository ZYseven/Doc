import 'package:flutter_test/flutter_test.dart';
import 'package:doc_mobile/core/markdown/markdown_outline.dart';

void main() {
  group('MarkdownOutlineParser.parse', () {
    test('extracts h1, h2, h3 headings', () {
      const content = '# Title\n\n## Section\nContent\n### Sub\nMore';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 3);
      expect(items[0].level, 1);
      expect(items[0].title, 'Title');
      expect(items[1].level, 2);
      expect(items[1].title, 'Section');
      expect(items[2].level, 3);
      expect(items[2].title, 'Sub');
    });

    test('ignores headings inside fenced code blocks (```)', () {
      const content = '# Real\n```\n# Fake inside code\n```\n## Also real';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 2);
      expect(items[0].title, 'Real');
      expect(items[1].title, 'Also real');
    });

    test('ignores headings inside fenced code blocks (~~~)', () {
      const content = '# Real\n~~~\n# Fake\n~~~\n## Real2';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 2);
      expect(items[0].title, 'Real');
      expect(items[1].title, 'Real2');
    });

    test('handles leading whitespace before #', () {
      const content = '  ## Title\n   ### Sub';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 2);
      expect(items[0].title, 'Title');
      expect(items[1].title, 'Sub');
    });

    test('strips trailing # characters', () {
      const content = '## Title ##\n### Sub ###';
      final items = MarkdownOutlineParser.parse(content);
      expect(items[0].title, 'Title');
      expect(items[1].title, 'Sub');
    });

    test('ignores #tag (no space after #)', () {
      const content = '# Real\n#tag should be ignored\n## Also real';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 2);
      expect(items[0].title, 'Real');
      expect(items[1].title, 'Also real');
    });

    test('ignores empty titles', () {
      const content = '# \n## Real';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 1);
      expect(items[0].title, 'Real');
    });

    test('only returns h1–h3 (not h4–h6)', () {
      const content = '# H1\n## H2\n### H3\n#### H4\n##### H5\n###### H6';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 3);
      expect(items.map((e) => e.level), [1, 2, 3]);
    });

    test('returns empty list for empty content', () {
      final items = MarkdownOutlineParser.parse('');
      expect(items, isEmpty);
    });

    test('returns empty list for content with no headings', () {
      final items = MarkdownOutlineParser.parse('Just some text.\nNo headings here.');
      expect(items, isEmpty);
    });

    test('ignores headings in list items', () {
      // "- # title" should not be treated as a heading because the dash
      // comes before the #.  The regex requires the # at the start (with
      // optional whitespace) so it correctly skips this.
      const content = '- # Not a heading\n  - ## Also not\n# Real heading';
      final items = MarkdownOutlineParser.parse(content);
      // "- # Not a heading" has a dash before the #, so it doesn't match.
      // Actually the regex checks the line as-is: `- # ...` → the line
      // starts with `-`, not `#` or whitespace, so no match. ✓
      expect(items.length, 1);
      expect(items[0].title, 'Real heading');
    });

    test('line indices are 0-based and correct', () {
      const content = 'text\n# First\nmore\n## Second\n#### H4';
      final items = MarkdownOutlineParser.parse(content);
      expect(items[0].line, 1); // "# First" is on line 1 (0-indexed)
      expect(items[1].line, 3); // "## Second" is on line 3
      // H4 is skipped
      expect(items.length, 2);
    });

    test('supports language-annotated code fences', () {
      const content = '# Real\n```dart\n# Not a heading\n```\n## Real2';
      final items = MarkdownOutlineParser.parse(content);
      expect(items.length, 2);
      expect(items[0].title, 'Real');
      expect(items[1].title, 'Real2');
    });
  });

  group('MarkdownOutlineParser.lineCount', () {
    test('returns 2 for empty content (split yields 1 element + 1)', () {
      // "".split('\n') returns [''] (length 1), + 1 = 2.
      // parse('') returns [] so lineCount is never used for ratio.
      expect(MarkdownOutlineParser.lineCount(''), 2);
    });

    test('returns lines + 1', () {
      expect(MarkdownOutlineParser.lineCount('a\nb\nc'), 4); // 3 lines + 1
    });

    test('returns 2 for single line', () {
      expect(MarkdownOutlineParser.lineCount('hello'), 2);
    });
  });
}
