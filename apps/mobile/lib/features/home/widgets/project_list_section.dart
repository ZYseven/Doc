import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../theme/theme_tokens.dart';
import '../../../providers/mock_data_provider.dart';

class ProjectListSection extends ConsumerWidget {
  const ProjectListSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final files = ref.watch(mockFileTreeProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          '项目',
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            color: tokens.textMuted,
            letterSpacing: 0.5,
          ),
        ),
        const SizedBox(height: 12),
        ...files.where((f) => f.isFolder).map((folder) {
          return Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: tokens.surfaceElevated,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: tokens.border),
            ),
            child: Row(
              children: [
                Icon(Icons.folder_rounded, color: tokens.accent, size: 22),
                const SizedBox(width: 12),
                Text(
                  folder.name,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w500,
                    color: tokens.textPrimary,
                  ),
                ),
                const Spacer(),
                Text(
                  '${folder.children.length} 个文件',
                  style: TextStyle(
                    fontSize: 13,
                    color: tokens.textMuted,
                  ),
                ),
              ],
            ),
          );
        }),
      ],
    );
  }
}
