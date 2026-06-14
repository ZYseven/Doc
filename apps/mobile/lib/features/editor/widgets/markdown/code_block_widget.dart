import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class CodeBlockWidget extends StatelessWidget {
  final String code;
  final String? language;
  final TextSpan highlightedSpan;
  final bool isDark;
  final double fontSize;

  const CodeBlockWidget({
    super.key,
    required this.code,
    this.language,
    required this.highlightedSpan,
    required this.isDark,
    this.fontSize = 14,
  });

  String get _languageLabel {
    final lang = language?.trim() ?? '';
    if (lang.isEmpty) return 'code';
    switch (lang.toLowerCase()) {
      case 'ts': return 'typescript';
      case 'js': return 'javascript';
      case 'py': return 'python';
      case 'sh': return 'bash';
      case 'yml': return 'yaml';
      case 'md': return 'markdown';
      default: return lang;
    }
  }

  void _copyToClipboard(BuildContext context) {
    Clipboard.setData(ClipboardData(text: code));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('已复制代码'),
        duration: Duration(seconds: 1),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final codeBg = isDark ? const Color(0xFF1A1A1D) : const Color(0xFFF5F5F6);
    final headerBg = isDark ? const Color(0xFF202024) : const Color(0xFFEFEFF1);
    final border = isDark ? const Color(0xFF2C2C32) : const Color(0xFFE4E4E9);
    final muted = isDark ? const Color(0xFF7D7D88) : const Color(0xFF8E8E96);

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.symmetric(vertical: 14),
      decoration: BoxDecoration(
        color: codeBg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: border, width: 0.5),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          // Slim header
          Container(
            height: 34,
            padding: const EdgeInsets.symmetric(horizontal: 14),
            decoration: BoxDecoration(
              color: headerBg,
              border: Border(bottom: BorderSide(color: border, width: 0.5)),
            ),
            child: Row(
              children: [
                Text(
                  _languageLabel,
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: muted),
                ),
                const Spacer(),
                GestureDetector(
                  onTap: () => _copyToClipboard(context),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                    child: Text('复制', style: TextStyle(fontSize: 12, color: muted)),
                  ),
                ),
              ],
            ),
          ),
          // Code body
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            physics: const ClampingScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
            child: SelectableText.rich(
              highlightedSpan,
              style: TextStyle(
                fontFamily: 'monospace',
                fontSize: fontSize,
                height: 1.5,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
