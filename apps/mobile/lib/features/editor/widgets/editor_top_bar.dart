import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import '../../../core/widgets/doc_icon_button.dart';
import '../../../theme/theme_tokens.dart';
import '../editor_controller.dart';

class EditorTopBar extends ConsumerWidget {
  final String fileName;
  final VoidCallback? onMenuTap;
  final VoidCallback? onToggleMode;
  final Widget? leading;

  const EditorTopBar({
    super.key,
    required this.fileName,
    this.onMenuTap,
    this.onToggleMode,
    this.leading,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final editorState = ref.watch(editorControllerProvider);
    final isSource = editorState.mode == EditorMode.source;

    return RepaintBoundary(
      child: SizedBox(
        height: 60,
        child: Stack(
          alignment: Alignment.center,
          children: [
            // Left: custom leading widget or default menu icon.
            // Hidden when neither is provided (e.g. tablet layout uses the
            // sidebarʼs own collapse / rail expand buttons instead).
            if (leading != null || onMenuTap != null)
              Positioned(
                left: 12,
                child: leading ??
                    DocIconButton(icon: Icons.menu_rounded, onTap: onMenuTap),
              ),
            // Center: fileName pill
            GestureDetector(
              onTap: () => _showFileInfo(context, editorState, tokens),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(color: tokens.glass, borderRadius: BorderRadius.circular(20), border: Border.all(color: tokens.border)),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 140),
                      child: Text(editorState.displayName, style: TextStyle(fontSize: 13, color: tokens.textSecondary), overflow: TextOverflow.ellipsis),
                    ),
                    if (editorState.isDirty) ...[
                      const SizedBox(width: 6),
                      Container(width: 6, height: 6, decoration: BoxDecoration(color: tokens.accent, shape: BoxShape.circle)),
                    ],
                  ],
                ),
              ),
            ),
            // Right: mode toggle + more
            Positioned(
              right: 8,
              child: Container(
              height: 44,
              padding: const EdgeInsets.symmetric(horizontal: 4),
              decoration: BoxDecoration(
                color: tokens.surfaceElevated.withValues(alpha: 0.85),
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: tokens.border),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  GestureDetector(
                    onTap: onToggleMode,
                    child: SizedBox(
                      width: 40, height: 40,
                      child: Icon(
                        isSource ? Icons.visibility_rounded : Icons.edit_rounded,
                        color: isSource ? tokens.accent : tokens.textSecondary,
                        size: 22,
                      ),
                    ),
                  ),
                  GestureDetector(
                    onTap: () => _showMoreSheet(context, ref),
                    child: const SizedBox(
                      width: 40, height: 40,
                      child: Icon(Icons.more_horiz_rounded, size: 22),
                    ),
                  ),
                ],
              ),
            ),
          ),
          ],
        ),
      ),
    );
  }

  void _showMoreSheet(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final editorState = ref.read(editorControllerProvider);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      isDismissible: true,
      enableDrag: true,
      useSafeArea: true,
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
                child: Container(
                  padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
                  decoration: BoxDecoration(
                    color: tokens.surfaceElevated,
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
                    border: Border.all(color: tokens.border),
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
                      const SizedBox(height: 20),
                      _SheetItem(icon: Icons.add_rounded, label: '新建文档', tokens: tokens, onTap: () async {
                        Navigator.pop(ctx);
                        if (editorState.isDirty) {
                          await ref.read(editorControllerProvider.notifier).save();
                          ref.invalidate(fileListProvider);
                        }
                        ref.read(editorControllerProvider.notifier).newUntitledDocument();
                      }),
                      _SheetItem(icon: Icons.save_rounded, label: '保存', tokens: tokens, onTap: () async {
                        Navigator.pop(ctx);
                        await ref.read(editorControllerProvider.notifier).save();
                        ref.invalidate(fileListProvider);
                        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('已保存')));
                      }),
                      _SheetItem(icon: Icons.share_rounded, label: '分享', tokens: tokens, onTap: () {
                        Navigator.pop(ctx);
                        if (editorState.content.isEmpty) {
                          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('当前文档为空')));
                        } else {
                          Share.share(editorState.content, subject: editorState.displayName);
                        }
                      }),
                      _SheetItem(icon: Icons.copy_rounded, label: '复制内容', tokens: tokens, onTap: () {
                        Navigator.pop(ctx);
                        Clipboard.setData(ClipboardData(text: editorState.content));
                        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('已复制内容')));
                      }),
                      _SheetItem(icon: Icons.info_outline_rounded, label: '文件信息', tokens: tokens, onTap: () {
                        Navigator.pop(ctx);
                        _showFileInfo(context, editorState, tokens);
                      }),
                      if (editorState.relativePath != null)
                        _SheetItem(icon: Icons.history_rounded, label: '版本历史', tokens: tokens, onTap: () {
                          Navigator.pop(ctx);
                          context.push('/version-history', extra: {
                            'relativePath': editorState.relativePath!,
                            'fileName': editorState.displayName,
                          });
                        }),
                      _SheetItem(icon: Icons.edit_rounded, label: '重命名', tokens: tokens, onTap: () {
                        Navigator.pop(ctx);
                        _showRenameSheet(context, ref, editorState, tokens);
                      }),
                      _SheetItem(icon: Icons.delete_outline_rounded, label: '删除到回收站', tokens: tokens, isDestructive: true, onTap: () async {
                        Navigator.pop(ctx);
                        await ref.read(editorControllerProvider.notifier).deleteCurrentFile();
                        ref.invalidate(fileListProvider);
                        ref.invalidate(trashListProvider);
                        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('已移至回收站')));
                      }),
                    ],
                  ),
                ),
              ),
            ),
            SizedBox(height: bottomInset),
          ],
        );
      },
    );
  }

  void _showFileInfo(BuildContext context, EditorState state, DocThemeTokens tokens) {
    final stats = state.stats;
    showModalBottomSheet(
      context: context,
      isDismissible: true,
      enableDrag: true,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.black.withValues(alpha: 0.35),
      builder: (ctx) => RepaintBoundary(
        child: Container(
          padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
          decoration: BoxDecoration(
            color: tokens.surfaceElevated,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
            border: Border.all(color: tokens.border),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
              const SizedBox(height: 20),
              Text('文件信息', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
              const SizedBox(height: 16),
              _InfoRow(label: '文件名', value: state.displayName, tokens: tokens),
              _InfoRow(label: '路径', value: state.relativePath ?? '尚未保存', tokens: tokens),
              _InfoRow(label: '状态', value: state.isUntitled ? '未命名' : (state.isDirty ? '已修改' : '已保存'), tokens: tokens),
              _InfoRow(label: '字数', value: '${stats.words}', tokens: tokens),
              _InfoRow(label: '字符数', value: '${stats.characters}', tokens: tokens),
              _InfoRow(label: '行数', value: '${stats.lines}', tokens: tokens),
            ],
          ),
        ),
      ),
    );
  }

  void _showRenameSheet(BuildContext context, WidgetRef ref, EditorState state, DocThemeTokens tokens) {
    final controller = TextEditingController(text: state.displayName);
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      isDismissible: true,
      enableDrag: true,
      useSafeArea: false,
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
                child: Container(
                  padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
                  decoration: BoxDecoration(
                    color: tokens.surfaceElevated,
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
                    border: Border.all(color: tokens.border),
                  ),
                  child: SingleChildScrollView(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
                        const SizedBox(height: 20),
                        Text('重命名', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
                        const SizedBox(height: 16),
                        TextField(
                          controller: controller,
                          autofocus: false,
                          style: TextStyle(color: tokens.textPrimary),
                          decoration: InputDecoration(
                            hintText: '输入新名称', hintStyle: TextStyle(color: tokens.textMuted),
                            filled: true, fillColor: tokens.searchBg,
                            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
                          ),
                        ),
                        const SizedBox(height: 20),
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton(
                            onPressed: () async {
                              Navigator.pop(ctx);
                              if (controller.text.isNotEmpty && state.relativePath != null) {
                                try {
                                  await ref.read(fileRepoProvider).rename(relativePath: state.relativePath!, newName: controller.text);
                                  await ref.read(editorControllerProvider.notifier).renameCurrentFile(controller.text);
                                  ref.invalidate(fileListProvider);
                                  if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('重命名成功')));
                                } catch (e) {
                                  if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
                                }
                              }
                            },
                            style: ElevatedButton.styleFrom(backgroundColor: tokens.accent, foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)), padding: const EdgeInsets.symmetric(vertical: 14)),
                            child: const Text('确认'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            SizedBox(height: bottomInset),
          ],
        );
      },
    );
  }
}

class _SheetItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final DocThemeTokens tokens;
  final bool isDestructive;
  final VoidCallback? onTap;
  const _SheetItem({required this.icon, required this.label, required this.tokens, this.isDestructive = false, this.onTap});
  @override
  Widget build(BuildContext context) {
    final color = isDestructive ? Colors.red : tokens.textPrimary;
    return SizedBox(
      width: double.infinity,
      child: InkWell(onTap: onTap, borderRadius: BorderRadius.circular(16),
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 14),
          child: Row(children: [Icon(icon, color: isDestructive ? Colors.red : tokens.textSecondary, size: 22), const SizedBox(width: 16), Text(label, style: TextStyle(fontSize: 16, color: color))]))),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;
  final DocThemeTokens tokens;
  const _InfoRow({required this.label, required this.value, required this.tokens});
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(children: [
        SizedBox(width: 70, child: Text(label, style: TextStyle(fontSize: 14, color: tokens.textMuted))),
        Expanded(child: Text(value, style: TextStyle(fontSize: 14, color: tokens.textPrimary))),
      ]),
    );
  }
}
