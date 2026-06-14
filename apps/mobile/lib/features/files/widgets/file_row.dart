import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../../theme/theme_tokens.dart';
import '../../../providers/mock_data_provider.dart';

class FileRow extends StatelessWidget {
  final MockFile file;
  final int depth;
  final VoidCallback? onTap;

  const FileRow({
    super.key,
    required this.file,
    this.depth = 0,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    return GestureDetector(
      onTap: onTap,
      onLongPress: () => _showActions(context),
      child: Container(
        height: 56,
        padding: EdgeInsets.only(left: 16.0 + depth * 24, right: 8),
        child: Row(
          children: [
            Icon(
              file.isFolder
                  ? Icons.folder_rounded
                  : Icons.description_outlined,
              color: file.isFolder ? tokens.accent : tokens.textMuted,
              size: 20,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                file.name,
                style: TextStyle(
                  fontSize: 16,
                  fontWeight:
                      file.isFolder ? FontWeight.w500 : FontWeight.w400,
                  color: tokens.textPrimary,
                ),
                overflow: TextOverflow.ellipsis,
              ),
            ),
            Icon(Icons.chevron_right_rounded, color: tokens.textMuted, size: 18),
          ],
        ),
      ),
    );
  }

  void _showActions(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    showModalBottomSheet(
      context: context,
      isDismissible: true,
      enableDrag: true,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.black.withValues(alpha: 0.35),
      builder: (context) => RepaintBoundary(
        child: Container(
          padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
          decoration: BoxDecoration(
            color: tokens.surfaceElevated,
            borderRadius:
                const BorderRadius.vertical(top: Radius.circular(32)),
            border: Border.all(color: tokens.border),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: tokens.textMuted,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              const SizedBox(height: 20),
              _ActionItem(
                icon: Icons.open_in_new_rounded,
                label: '打开',
                tokens: tokens,
                onTap: () {
                  Navigator.pop(context);
                  context.push('/editor', extra: file.path);
                },
              ),
              _ActionItem(
                icon: Icons.edit_rounded,
                label: '重命名',
                tokens: tokens,
              ),
              _ActionItem(
                icon: Icons.delete_outline_rounded,
                label: '删除',
                tokens: tokens,
                isDestructive: true,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ActionItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final DocThemeTokens tokens;
  final bool isDestructive;
  final VoidCallback? onTap;

  const _ActionItem({
    required this.icon,
    required this.label,
    required this.tokens,
    this.isDestructive = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = isDestructive ? Colors.red : tokens.textPrimary;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 56,
        padding: const EdgeInsets.symmetric(horizontal: 8),
        child: Row(
          children: [
            Icon(icon, color: color, size: 22),
            const SizedBox(width: 16),
            Text(label, style: TextStyle(fontSize: 16, color: color)),
          ],
        ),
      ),
    );
  }
}
