import 'package:flutter/material.dart';
import '../../../theme/theme_tokens.dart';

class FileActionSheet extends StatelessWidget {
  final String fileName;
  final VoidCallback? onOpen;
  final VoidCallback? onRename;
  final VoidCallback? onDelete;

  const FileActionSheet({
    super.key,
    required this.fileName,
    this.onOpen,
    this.onRename,
    this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    return Container(
      padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
      decoration: BoxDecoration(
        color: tokens.surfaceElevated,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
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
            label: 'Open',
            tokens: tokens,
            onTap: () {
              Navigator.pop(context);
              onOpen?.call();
            },
          ),
          _ActionItem(
            icon: Icons.edit_rounded,
            label: 'Rename',
            tokens: tokens,
            onTap: () {
              Navigator.pop(context);
              onRename?.call();
            },
          ),
          _ActionItem(
            icon: Icons.delete_outline_rounded,
            label: 'Delete',
            tokens: tokens,
            isDestructive: true,
            onTap: () {
              Navigator.pop(context);
              onDelete?.call();
            },
          ),
        ],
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
      behavior: HitTestBehavior.opaque,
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
