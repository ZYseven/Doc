class DocumentStats {
  final int characters;
  final int charactersNoWhitespace;
  final int words;
  final int lines;

  const DocumentStats({
    required this.characters,
    required this.charactersNoWhitespace,
    required this.words,
    required this.lines,
  });

  factory DocumentStats.fromContent(String content) {
    final runes = content.runes.length;
    final noSpace = content.replaceAll(RegExp(r'\s'), '').runes.length;
    final lines = content.isEmpty ? 0 : content.split('\n').length;
    int words = 0;
    final segments = content.split(RegExp(r'[\s\n\r\t]+'));
    for (final seg in segments) {
      if (seg.isEmpty) continue;
      final cjk = RegExp(r'[\u4e00-\u9fff\u3400-\u4dbf]').allMatches(seg).length;
      final latin = seg.replaceAll(RegExp(r'[\u4e00-\u9fff\u3400-\u4dbf]'), '');
      final latinWords = latin.split(RegExp(r'[a-zA-Z0-9]+')).where((s) => s.isNotEmpty).length;
      words += cjk + latinWords;
    }
    return DocumentStats(characters: runes, charactersNoWhitespace: noSpace, words: words, lines: lines);
  }
}
