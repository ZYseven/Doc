import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../theme/theme_tokens.dart';
import '../../theme/theme_controller.dart';
import 'widgets/theme_mode_selector.dart';
import 'widgets/accent_color_picker.dart';

class AppearancePage extends ConsumerWidget {
  const AppearancePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final themeState = ref.watch(themeControllerProvider);

    return Scaffold(
      backgroundColor: tokens.pageBg,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(
                children: [
                  GestureDetector(
                    onTap: () => context.pop(),
                    child: Icon(Icons.arrow_back_ios_rounded,
                        color: tokens.textPrimary, size: 20),
                  ),
                  const Spacer(),
                  Text(
                    '外观',
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w600,
                      color: tokens.textPrimary,
                    ),
                  ),
                  const Spacer(),
                  const SizedBox(width: 20),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                children: [
                  Text(
                    '主题模式',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: tokens.textMuted,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 12),
                  ThemeModeSelector(
                    currentMode: themeState.mode,
                    onChanged: (mode) {
                      ref.read(themeControllerProvider.notifier).setMode(mode);
                    },
                  ),
                  const SizedBox(height: 32),
                  Text(
                    '主题色',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: tokens.textMuted,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 12),
                  AccentColorPicker(
                    selectedColor: themeState.accentColor,
                    onColorSelected: (color) {
                      ref
                          .read(themeControllerProvider.notifier)
                          .setAccentColor(color);
                    },
                  ),
                  const SizedBox(height: 32),
                  Text(
                    '预览',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: tokens.textMuted,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 12),
                  _ThemePreview(tokens: tokens),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ThemePreview extends StatelessWidget {
  final DocThemeTokens tokens;

  const _ThemePreview({required this.tokens});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: tokens.surfaceElevated,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: tokens.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '标题',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: tokens.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '这是一段用于预览当前主题设置的示例文本。',
            style: TextStyle(
              fontSize: 16,
              color: tokens.textSecondary,
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              border: Border(
                left: BorderSide(color: tokens.accent, width: 3),
              ),
            ),
            child: Text(
              '带主题色边框的引用块',
              style: TextStyle(
                fontSize: 14,
                fontStyle: FontStyle.italic,
                color: tokens.textSecondary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
