import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';

class DocSyntaxHighlighter extends SyntaxHighlighter {
  final bool isDark;

  DocSyntaxHighlighter({required this.isDark});

  // Obsidian-like token colors
  Color get _keyword   => isDark ? const Color(0xFFFF7BB2) : const Color(0xFFA626A4);
  Color get _string    => isDark ? const Color(0xFFA8D672) : const Color(0xFF407C2A);
  Color get _comment   => isDark ? const Color(0xFF7A828E) : const Color(0xFF8A8A92);
  Color get _number    => isDark ? const Color(0xFF79C0FF) : const Color(0xFF986801);
  Color get _function  => isDark ? const Color(0xFFD2A8FF) : const Color(0xFF4078F2);
  Color get _annotation => isDark ? const Color(0xFF79C0FF) : const Color(0xFFCA1243);
  Color get _defaultText => isDark ? const Color(0xFFE1E4E8) : const Color(0xFF2F3037);

  static final _keywords = {
    'abstract', 'as', 'async', 'await', 'break', 'case', 'catch', 'class',
    'const', 'continue', 'default', 'do', 'else', 'enum', 'export', 'extends',
    'extension', 'external', 'factory', 'false', 'final', 'finally', 'for',
    'Function', 'get', 'hide', 'if', 'implements', 'import', 'in', 'interface',
    'is', 'late', 'library', 'mixin', 'new', 'null', 'on', 'operator',
    'part', 'required', 'rethrow', 'return', 'set', 'show', 'static',
    'super', 'switch', 'sync', 'this', 'throw', 'true', 'try', 'typedef',
    'var', 'void', 'while', 'with', 'yield',
    'let', 'function', 'typeof', 'instanceof', 'delete', 'from',
    'any', 'string', 'number', 'boolean',
    'def', 'self', 'None', 'True', 'False', 'and', 'or', 'not', 'pass',
    'raise', 'except', 'lambda', 'nonlocal', 'global',
  };

  static final _builtins = {
    'print', 'int', 'double', 'String', 'bool', 'List', 'Map', 'Set',
    'Future', 'Stream', 'Object', 'dynamic', 'Never', 'num',
    'DateTime', 'Duration', 'RegExp', 'Iterable', 'StatefulWidget',
    'StatelessWidget', 'BuildContext', 'Widget', 'Text', 'Container',
    'Column', 'Row', 'Scaffold', 'AppBar', 'Padding', 'Center', 'Icon',
    'console', 'document', 'window', 'Math', 'JSON', 'Array', 'Error',
    'Promise', 'Symbol', 'undefined', 'NaN', 'Infinity',
    'Flutter', 'Dart',
  };

  @override
  TextSpan format(String source) {
    if (source.isEmpty) return const TextSpan(text: '');

    final spans = <TextSpan>[];
    final buf = StringBuffer();
    int i = 0;

    void flushBuffer() {
      if (buf.isNotEmpty) {
        spans.add(TextSpan(text: buf.toString(), style: TextStyle(color: _defaultText)));
        buf.clear();
      }
    }

    while (i < source.length) {
      // Line comment //
      if (i < source.length - 1 && source[i] == '/' && source[i + 1] == '/') {
        flushBuffer();
        final end = source.indexOf('\n', i);
        final commentEnd = end == -1 ? source.length : end;
        spans.add(TextSpan(
          text: source.substring(i, commentEnd),
          style: TextStyle(color: _comment, fontStyle: FontStyle.italic),
        ));
        i = commentEnd;
        continue;
      }

      // Block comment /* */
      if (i < source.length - 1 && source[i] == '/' && source[i + 1] == '*') {
        flushBuffer();
        final end = source.indexOf('*/', i + 2);
        final blockEnd = end == -1 ? source.length : end + 2;
        spans.add(TextSpan(
          text: source.substring(i, blockEnd),
          style: TextStyle(color: _comment, fontStyle: FontStyle.italic),
        ));
        i = blockEnd;
        continue;
      }

      // Triple-quoted string
      if (i < source.length - 2 &&
          ((source[i] == '"' && source[i + 1] == '"' && source[i + 2] == '"') ||
           (source[i] == "'" && source[i + 1] == "'" && source[i + 2] == "'"))) {
        flushBuffer();
        final quote = source.substring(i, i + 3);
        final end = source.indexOf(quote, i + 3);
        final strEnd = end == -1 ? source.length : end + 3;
        spans.add(TextSpan(text: source.substring(i, strEnd), style: TextStyle(color: _string)));
        i = strEnd;
        continue;
      }

      // Single/double quoted string
      if (source[i] == '"' || source[i] == "'") {
        flushBuffer();
        final quote = source[i];
        int j = i + 1;
        while (j < source.length && source[j] != quote) {
          if (source[j] == '\\') j++;
          j++;
        }
        if (j < source.length) j++;
        spans.add(TextSpan(text: source.substring(i, j), style: TextStyle(color: _string)));
        i = j;
        continue;
      }

      // Backtick string
      if (source[i] == '`') {
        flushBuffer();
        final end = source.indexOf('`', i + 1);
        final btEnd = end == -1 ? source.length : end + 1;
        spans.add(TextSpan(text: source.substring(i, btEnd), style: TextStyle(color: _string)));
        i = btEnd;
        continue;
      }

      // Hash comment
      if (source[i] == '#') {
        flushBuffer();
        final end = source.indexOf('\n', i);
        final commentEnd = end == -1 ? source.length : end;
        spans.add(TextSpan(
          text: source.substring(i, commentEnd),
          style: TextStyle(color: _comment, fontStyle: FontStyle.italic),
        ));
        i = commentEnd;
        continue;
      }

      // Annotation
      if (source[i] == '@' && (i == 0 || source[i - 1] == ' ' || source[i - 1] == '\n')) {
        flushBuffer();
        final start = i;
        i++;
        while (i < source.length && (_isAlphaNum(source[i]) || source[i] == '_')) { i++; }
        spans.add(TextSpan(text: source.substring(start, i), style: TextStyle(color: _annotation)));
        continue;
      }

      // Number
      if (_isDigit(source[i]) || (source[i] == '.' && i + 1 < source.length && _isDigit(source[i + 1]))) {
        flushBuffer();
        final start = i;
        if (source[i] == '.') { i++; }
        while (i < source.length && _isDigit(source[i])) { i++; }
        if (i < source.length && source[i] == '.') { i++; while (i < source.length && _isDigit(source[i])) { i++; } }
        spans.add(TextSpan(text: source.substring(start, i), style: TextStyle(color: _number)));
        continue;
      }

      // Word
      if (_isAlpha(source[i]) || source[i] == '_') {
        final start = i;
        while (i < source.length && (_isAlphaNum(source[i]) || source[i] == '_')) { i++; }
        final word = source.substring(start, i);
        int k = i;
        while (k < source.length && (source[k] == ' ' || source[k] == '\t')) { k++; }
        final isFunctionCall = k < source.length && source[k] == '(';
        flushBuffer();
        if (_keywords.contains(word)) {
          spans.add(TextSpan(text: word, style: TextStyle(color: _keyword, fontWeight: FontWeight.w600)));
        } else if (_builtins.contains(word)) {
          spans.add(TextSpan(text: word, style: TextStyle(color: _function)));
        } else if (word[0] == word[0].toUpperCase()) {
          spans.add(TextSpan(text: word, style: TextStyle(color: _function)));
        } else if (isFunctionCall) {
          spans.add(TextSpan(text: word, style: TextStyle(color: _function)));
        } else {
          buf.write(word);
        }
        continue;
      }

      buf.write(source[i]);
      i++;
    }

    flushBuffer();
    if (spans.isEmpty) return TextSpan(text: source, style: TextStyle(color: _defaultText));
    return TextSpan(children: spans);
  }

  bool _isAlpha(String c) => (c.codeUnitAt(0) >= 65 && c.codeUnitAt(0) <= 90) || (c.codeUnitAt(0) >= 97 && c.codeUnitAt(0) <= 122);
  bool _isDigit(String c) => c.codeUnitAt(0) >= 48 && c.codeUnitAt(0) <= 57;
  bool _isAlphaNum(String c) => _isAlpha(c) || _isDigit(c);
}
