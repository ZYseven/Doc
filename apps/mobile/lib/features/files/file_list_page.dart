import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/widgets/empty_state.dart';
import '../../providers/mock_data_provider.dart';
import '../../theme/theme_tokens.dart';
import 'widgets/file_row.dart';

class FileListPage extends ConsumerWidget {
  const FileListPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final files = ref.watch(mockFileTreeProvider);

    return Scaffold(
      backgroundColor: const Color(0xFF1C1C1E),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 16, 24, 0),
              child: _SearchBar(tokens: tokens),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: files.isEmpty
                  ? const EmptyState(
                      icon: Icons.folder_open_rounded,
                      title: '暂无文件',
                      subtitle: '创建一个新的 Markdown 文件开始使用',
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      itemCount: _countItems(files),
                      itemBuilder: (context, index) {
                        return _buildItem(context, files, index, tokens);
                      },
                    ),
            ),
            _BottomActions(tokens: tokens),
          ],
        ),
      ),
    );
  }

  int _countItems(List<MockFile> files) {
    int count = 0;
    for (final f in files) {
      count++;
      if (f.isFolder) count += _countItems(f.children);
    }
    return count;
  }

  Widget _buildItem(
    BuildContext context,
    List<MockFile> files,
    int index,
    DocThemeTokens tokens,
  ) {
    int current = 0;
    MockFile? target;
    MockFile? parent;

    bool find(List<MockFile> list, int targetIndex, MockFile? parentNode) {
      for (final f in list) {
        if (current == targetIndex) {
          target = f;
          parent = parentNode;
          return true;
        }
        current++;
        if (f.isFolder && find(f.children, targetIndex, f)) return true;
      }
      return false;
    }

    find(files, index, null);
    if (target == null) return const SizedBox.shrink();

    return FileRow(
      file: target!,
      depth: parent != null ? 1 : 0,
      onTap: () {
        if (!target!.isFolder) {
          context.push('/editor', extra: target!.path);
        }
      },
    );
  }
}

class _SearchBar extends StatelessWidget {
  final DocThemeTokens tokens;

  const _SearchBar({required this.tokens});

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 44,
      padding: const EdgeInsets.symmetric(horizontal: 16),
      decoration: BoxDecoration(
        color: tokens.surfaceElevated,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: tokens.border),
      ),
      child: Row(
        children: [
          Icon(Icons.search_rounded, color: tokens.textMuted, size: 18),
          const SizedBox(width: 8),
          Text(
            '搜索文件...',
            style: TextStyle(color: tokens.textMuted, fontSize: 14),
          ),
        ],
      ),
    );
  }
}

class _BottomActions extends StatelessWidget {
  final DocThemeTokens tokens;

  const _BottomActions({required this.tokens});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(24, 12, 24, 16),
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: tokens.border)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
        children: [
          _ActionBtn(
            icon: Icons.add_rounded,
            label: '新建文件',
            tokens: tokens,
          ),
          _ActionBtn(
            icon: Icons.create_new_folder_rounded,
            label: '新建文件夹',
            tokens: tokens,
          ),
          _ActionBtn(
            icon: Icons.settings_outlined,
            label: '设置',
            tokens: tokens,
            onTap: () => context.push('/settings'),
          ),
        ],
      ),
    );
  }
}

class _ActionBtn extends StatelessWidget {
  final IconData icon;
  final String label;
  final DocThemeTokens tokens;
  final VoidCallback? onTap;

  const _ActionBtn({
    required this.icon,
    required this.label,
    required this.tokens,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, color: tokens.textSecondary, size: 22),
          const SizedBox(height: 4),
          Text(
            label,
            style: TextStyle(fontSize: 11, color: tokens.textMuted),
          ),
        ],
      ),
    );
  }
}
