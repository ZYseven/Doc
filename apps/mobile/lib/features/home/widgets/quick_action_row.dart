import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../../core/widgets/glass_card.dart';
import '../../../theme/theme_tokens.dart';

class QuickActionRow extends StatelessWidget {
  const QuickActionRow({super.key});

  @override
  Widget build(BuildContext context) {
    return const Row(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: [
        _QuickAction(
          icon: Icons.add_rounded,
          label: '新建',
          onTap: '/editor',
          extra: 'new',
        ),
        _QuickAction(
          icon: Icons.sync_rounded,
          label: '同步',
          onTap: '/settings',
        ),
        _QuickAction(
          icon: Icons.folder_outlined,
          label: '文件',
          onTap: '/files',
        ),
      ],
    );
  }
}

class _QuickAction extends StatelessWidget {
  final IconData icon;
  final String label;
  final String onTap;
  final Object? extra;

  const _QuickAction({
    required this.icon,
    required this.label,
    required this.onTap,
    this.extra,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    return GestureDetector(
      onTap: () => context.push(onTap, extra: extra),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          GlassCard(
            padding: const EdgeInsets.all(24),
            borderRadius: 52,
            child: Icon(icon, size: 32, color: tokens.accent),
          ),
          const SizedBox(height: 10),
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w500,
              color: tokens.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}
