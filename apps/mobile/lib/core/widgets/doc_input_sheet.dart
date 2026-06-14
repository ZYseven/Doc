import 'package:flutter/material.dart';
import '../../theme/theme_tokens.dart';

/// 输入类 BottomSheet — 无 blur、无 AnimatedPadding、性能优先。
Future<String?> showDocInputSheet({
  required BuildContext context,
  required String title,
  required Widget Function(BuildContext, TextEditingController) builder,
  String? confirmText,
  String? initialText,
  ValueChanged<String?>? onConfirm,
}) {
  final tokens = Theme.of(context).extension<DocThemeTokens>()!;

  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    isDismissible: true,
    enableDrag: true,
    useSafeArea: false, // 我们自己在 builder 中处理 SafeArea，避免重复
    backgroundColor: Colors.transparent,
    barrierColor: Colors.black.withValues(alpha: 0.35),
    builder: (ctx) {
      final bottomInset = MediaQuery.viewInsetsOf(ctx).bottom;

      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SafeArea(
            top: false,
            child: RepaintBoundary(
              child: _DocInputSheetBody(
                tokens: tokens,
                title: title,
                builder: builder,
                confirmText: confirmText ?? '确认',
                initialText: initialText,
                onConfirm: onConfirm,
              ),
            ),
          ),
          SizedBox(height: bottomInset),
        ],
      );
    },
  );
}

class _DocInputSheetBody extends StatefulWidget {
  final DocThemeTokens tokens;
  final String title;
  final Widget Function(BuildContext, TextEditingController) builder;
  final String confirmText;
  final String? initialText;
  final ValueChanged<String?>? onConfirm;

  const _DocInputSheetBody({
    required this.tokens,
    required this.title,
    required this.builder,
    required this.confirmText,
    this.initialText,
    this.onConfirm,
  });

  @override
  State<_DocInputSheetBody> createState() => _DocInputSheetBodyState();
}

class _DocInputSheetBodyState extends State<_DocInputSheetBody> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialText);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _confirm() {
    final result = _controller.text;
    Navigator.pop(context, result);
    widget.onConfirm?.call(result);
  }

  @override
  Widget build(BuildContext context) {
    final tokens = widget.tokens;

    return Container(
      decoration: BoxDecoration(
        color: tokens.surfaceElevated,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
        border: Border.all(color: tokens.border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 2,
            offset: const Offset(0, -1),
          ),
        ],
      ),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: tokens.textMuted,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 20),
            Text(
              widget.title,
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w600,
                color: tokens.textPrimary,
              ),
            ),
            const SizedBox(height: 16),
            widget.builder(context, _controller),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _confirm,
                style: ElevatedButton.styleFrom(
                  backgroundColor: tokens.accent,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: Text(widget.confirmText),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// 输入框组件 — 非 autofocus，性能友好。
Widget buildInputField({
  required TextEditingController controller,
  required DocThemeTokens tokens,
  String? hintText,
  bool obscureText = false,
  TextInputType? keyboardType,
}) {
  return TextField(
    controller: controller,
    autofocus: false,
    obscureText: obscureText,
    keyboardType: keyboardType,
    style: TextStyle(color: tokens.textPrimary),
    decoration: InputDecoration(
      hintText: hintText,
      hintStyle: TextStyle(color: tokens.textMuted),
      filled: true,
      fillColor: tokens.searchBg,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: BorderSide.none,
      ),
    ),
  );
}
