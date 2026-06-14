import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/widgets/empty_state.dart';
import '../../data/repositories/file_repository_impl.dart';
import '../../theme/theme_tokens.dart';
import '../editor/editor_controller.dart';

class TrashPage extends ConsumerWidget {
  const TrashPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final asyncTrash = ref.watch(trashListProvider);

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
                    child: Icon(Icons.arrow_back_ios_rounded, color: tokens.textPrimary, size: 20),
                  ),
                  const Spacer(),
                  Text('回收站', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
                  const Spacer(),
                  asyncTrash.when(
                    data: (entries) => entries.isNotEmpty
                        ? TextButton(
                            onPressed: () => _confirmEmptyTrash(context, ref),
                            child: Text('清空', style: TextStyle(color: Colors.red, fontSize: 14)),
                          )
                        : const SizedBox(width: 20),
                    loading: () => const SizedBox(width: 20),
                    error: (_, errorStack) => const SizedBox(width: 20),
                  ),
                ],
              ),
            ),
            Expanded(
              child: asyncTrash.when(
                data: (entries) {
                  if (entries.isEmpty) {
                    return const EmptyState(
                      icon: Icons.delete_outline_rounded,
                      title: '回收站为空',
                      subtitle: '删除的文件会显示在这里',
                    );
                  }
                  return ListView.builder(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    itemCount: entries.length,
                    itemBuilder: (context, index) {
                      final entry = entries[index];
                      return _TrashItem(
                        entry: entry,
                        tokens: tokens,
                        onRestore: () async {
                          try {
                            final repo = ref.read(fileRepoProvider);
                            await repo.restoreTrashEntry(entry.id);
                            ref.invalidate(trashListProvider);
                            ref.invalidate(fileListProvider);
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(content: Text('已恢复 ${entry.fileName}')),
                              );
                            }
                          } catch (e) {
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(content: Text('恢复失败: $e')),
                              );
                            }
                          }
                        },
                        onDelete: () => _confirmPermanentDelete(context, ref, entry),
                      );
                    },
                  );
                },
                loading: () => Center(child: CircularProgressIndicator(color: tokens.accent)),
                error: (e, _) => Center(child: Text('加载失败: $e')),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _confirmPermanentDelete(BuildContext context, WidgetRef ref, TrashEntry entry) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: tokens.surfaceElevated,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text('彻底删除', style: TextStyle(color: tokens.textPrimary)),
        content: Text('确定要彻底删除 "${entry.fileName}" 吗？此操作不可恢复。', style: TextStyle(color: tokens.textSecondary)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text('取消', style: TextStyle(color: tokens.textMuted))),
          TextButton(
            onPressed: () async {
              Navigator.pop(context);
              await ref.read(fileRepoProvider).deleteTrashEntryPermanently(entry.id);
              ref.invalidate(trashListProvider);
            },
            child: Text('删除', style: TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
  }

  void _confirmEmptyTrash(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: tokens.surfaceElevated,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text('清空回收站', style: TextStyle(color: tokens.textPrimary)),
        content: Text('确定要清空回收站吗？所有文件将被彻底删除。', style: TextStyle(color: tokens.textSecondary)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: Text('取消', style: TextStyle(color: tokens.textMuted))),
          TextButton(
            onPressed: () async {
              Navigator.pop(context);
              await ref.read(fileRepoProvider).emptyTrash();
              ref.invalidate(trashListProvider);
            },
            child: Text('清空', style: TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
  }
}

class _TrashItem extends StatelessWidget {
  final TrashEntry entry;
  final DocThemeTokens tokens;
  final VoidCallback onRestore;
  final VoidCallback onDelete;

  const _TrashItem({required this.entry, required this.tokens, required this.onRestore, required this.onDelete});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: tokens.surfaceElevated,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: tokens.border),
      ),
      child: Row(
        children: [
          Icon(Icons.delete_outline_rounded, color: tokens.textMuted, size: 20),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(entry.fileName, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w500, color: tokens.textPrimary)),
                const SizedBox(height: 2),
                Text('删除于 ${_formatDate(entry.deletedAt)}${_remainingDays(entry.deletedAt)}', style: TextStyle(fontSize: 12, color: tokens.textMuted)),
              ],
            ),
          ),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              GestureDetector(
                onTap: onRestore,
                child: Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(color: tokens.accentSoft, borderRadius: BorderRadius.circular(8)),
                  child: Icon(Icons.restore_rounded, color: tokens.accent, size: 18),
                ),
              ),
              const SizedBox(width: 8),
              GestureDetector(
                onTap: onDelete,
                child: Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(color: Colors.red.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
                  child: const Icon(Icons.close_rounded, color: Colors.red, size: 18),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  String _formatDate(DateTime date) {
    final now = DateTime.now();
    final diff = now.difference(date);
    if (diff.inDays > 0) return '${diff.inDays}天前';
    if (diff.inHours > 0) return '${diff.inHours}小时前';
    return '刚刚';
  }
}

String _remainingDays(DateTime deletedAt) {
  final remaining = const Duration(days: 7) - DateTime.now().difference(deletedAt);
  if (remaining.inDays > 0) return ' · 剩余${remaining.inDays}天';
  if (remaining.inHours > 0) return ' · 剩余${remaining.inHours}小时';
  return ' · 即将自动删除';
}
