import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../data/repositories/file_repository_impl.dart';
import '../../../theme/theme_tokens.dart';
import '../editor_controller.dart';

/// A single file / folder row with hover animation and tap/long-press support.
///
/// Public equivalent of the private `_FileItem` in [FileDrawer].
class FileTreeItem extends StatefulWidget {
  final DocFileNode file;
  final bool isCurrent;
  final int depth;
  final bool isExpanded;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;

  const FileTreeItem({
    super.key,
    required this.file,
    this.isCurrent = false,
    this.depth = 0,
    this.isExpanded = false,
    this.onTap,
    this.onLongPress,
  });

  @override
  State<FileTreeItem> createState() => _FileTreeItemState();
}

class _FileTreeItemState extends State<FileTreeItem> {
  bool _isHovered = false;

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final isCurrent = widget.isCurrent;

    return GestureDetector(
      onTap: widget.onTap,
      onLongPress: widget.onLongPress,
      onTapDown: (_) => setState(() => _isHovered = true),
      onTapUp: (_) => setState(() => _isHovered = false),
      onTapCancel: () => setState(() => _isHovered = false),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 120),
        height: 52,
        margin: const EdgeInsets.symmetric(vertical: 1),
        padding: EdgeInsets.only(
          left: 14.0 + widget.depth * 20,
          right: 14,
        ),
        decoration: BoxDecoration(
          color: isCurrent
              ? tokens.accentSoft
              : (_isHovered ? tokens.hoverBg : Colors.transparent),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            if (widget.file.isFolder)
              Icon(
                widget.isExpanded
                    ? Icons.expand_more
                    : Icons.chevron_right_rounded,
                color: tokens.textMuted,
                size: 18,
              )
            else
              const SizedBox(width: 18),
            const SizedBox(width: 8),
            Icon(
              widget.file.isFolder
                  ? Icons.folder_rounded
                  : Icons.description_outlined,
              color: isCurrent
                  ? tokens.accent
                  : (widget.file.isFolder
                      ? tokens.accent
                      : tokens.textMuted),
              size: 18,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                widget.file.name,
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: isCurrent ? FontWeight.w600 : FontWeight.w400,
                  color: isCurrent ? tokens.accent : tokens.textPrimary,
                ),
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Reusable file-tree panel.
///
/// Renders the workspace file tree using [DocFileNode] data from
/// [fileListProvider].  The parent owns expand/collapse state and tap
/// handlers so this widget can be shared between the phone drawer and
/// the tablet sidebar.
class FileTreePanel extends ConsumerWidget {
  /// Currently expanded folder paths (e.g. relative paths or names).
  final Set<String> expandedFolders;

  /// Called when a folder is tapped — the parent should toggle expansion.
  final ValueChanged<String> onToggleFolder;

  /// Called when a file is tapped.
  final void Function(DocFileNode file)? onFileTap;

  /// Called when a file or folder is long-pressed.
  final void Function(DocFileNode file)? onFileLongPress;

  /// The currently-open file path, used for highlighting.
  final String? currentRelativePath;

  const FileTreePanel({
    super.key,
    required this.expandedFolders,
    required this.onToggleFolder,
    this.onFileTap,
    this.onFileLongPress,
    this.currentRelativePath,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final asyncFiles = ref.watch(fileListProvider);

    return asyncFiles.when(
      data: (files) {
        if (files.isEmpty) {
          return _EmptyFileTree(tokens: tokens);
        }
        final fileCount = files.where((f) => !f.isFolder).length;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(28, 8, 28, 4),
              child: Row(
                children: [
                  Text(
                    '文件',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      color: tokens.textSecondary,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    '$fileCount 个文件',
                    style: TextStyle(fontSize: 13, color: tokens.textMuted),
                  ),
                ],
              ),
            ),
            ListView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              itemCount: files.length,
              itemBuilder: (context, index) =>
                  _buildNode(files[index], 0, tokens),
            ),
          ],
        );
      },
      loading: () => Center(
        child: CircularProgressIndicator(
          color: tokens.accent,
          strokeWidth: 2,
        ),
      ),
      error: (e, _) => Center(
        child: Text(
          '加载失败',
          style: TextStyle(color: tokens.textMuted, fontSize: 14),
        ),
      ),
    );
  }

  Widget _buildNode(DocFileNode node, int depth, DocThemeTokens tokens) {
    if (node.isFolder) {
      final folderKey = node.relativePath ?? node.name;
      final isExpanded = expandedFolders.contains(folderKey);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          FileTreeItem(
            file: node,
            depth: depth,
            isExpanded: isExpanded,
            onTap: () => onToggleFolder(folderKey),
            onLongPress: onFileLongPress != null
                ? () => onFileLongPress!(node)
                : null,
          ),
          if (isExpanded) ...[
            if (node.children.isEmpty)
              Padding(
                padding: EdgeInsets.only(left: (depth + 1) * 20.0 + 14),
                child: Text(
                  '空文件夹',
                  style: TextStyle(fontSize: 13, color: tokens.textMuted),
                ),
              )
            else
              for (final child in node.children)
                _buildNode(child, depth + 1, tokens),
          ],
        ],
      );
    }

    final isCurrent = node.relativePath == currentRelativePath;
    return FileTreeItem(
      file: node,
      isCurrent: isCurrent,
      depth: depth,
      onTap: onFileTap != null ? () => onFileTap!(node) : null,
      onLongPress:
          onFileLongPress != null ? () => onFileLongPress!(node) : null,
    );
  }
}

class _EmptyFileTree extends StatelessWidget {
  final DocThemeTokens tokens;
  const _EmptyFileTree({required this.tokens});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.article_outlined, size: 40, color: tokens.textMuted),
          const SizedBox(height: 12),
          Text(
            '暂无文件',
            style: TextStyle(
              color: tokens.textSecondary,
              fontSize: 16,
              fontWeight: FontWeight.w500,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            '点击新建开始写作',
            style: TextStyle(color: tokens.textMuted, fontSize: 13),
          ),
        ],
      ),
    );
  }
}
