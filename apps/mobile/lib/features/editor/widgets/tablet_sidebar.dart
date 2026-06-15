import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/markdown/markdown_outline.dart';
import '../../../data/repositories/file_repository_impl.dart';
import '../../../domain/repositories/git_repository_service.dart';
import '../../../theme/theme_tokens.dart';
import '../../sync/sync_controller.dart';
import '../editor_controller.dart';
import 'file_search_box.dart';
import 'file_tree_panel.dart';
import 'outline_panel.dart';
import 'quick_actions_panel.dart';
import 'tablet_sidebar_rail.dart'; // for TabletSidebarTab

/// Expanded tablet sidebar (320 dp) with tab switching between Files and
/// Outline, plus a search bar and quick actions.
class TabletSidebar extends ConsumerStatefulWidget {
  final TabletSidebarTab activeTab;
  final ValueChanged<TabletSidebarTab> onTabChanged;
  final VoidCallback onCollapse;
  final void Function(MarkdownOutlineItem item)? onOutlineItemTap;

  /// When true, the search field will be auto-focused after the first build.
  final bool focusSearchOnExpand;

  const TabletSidebar({
    super.key,
    required this.activeTab,
    required this.onTabChanged,
    required this.onCollapse,
    this.onOutlineItemTap,
    this.focusSearchOnExpand = false,
  });

  @override
  ConsumerState<TabletSidebar> createState() => _TabletSidebarState();
}

class _TabletSidebarState extends ConsumerState<TabletSidebar> {
  // ── Search state (local to this sidebar) ──
  final _searchController = TextEditingController();
  final _searchFocus = FocusNode();
  bool _isSearching = false;
  bool _searchLoading = false;
  List<FileSearchResult> _searchResults = [];

  // ── File tree state ──
  final Set<String> _expandedFolders = {''};

  // ── Auto-focus guard: only fire once per expand ──
  bool _didAutoFocus = false;

  @override
  void initState() {
    super.initState();
    if (widget.focusSearchOnExpand) {
      _scheduleAutoFocus();
    }
  }

  @override
  void didUpdateWidget(TabletSidebar oldWidget) {
    super.didUpdateWidget(oldWidget);
    // When the sidebar is always mounted (Stack approach), focusSearchOnExpand
    // can flip from false → true across rebuilds without going through
    // initState again.
    if (widget.focusSearchOnExpand && !oldWidget.focusSearchOnExpand) {
      _didAutoFocus = false;
      _scheduleAutoFocus();
    }
  }

  void _scheduleAutoFocus() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && !_didAutoFocus) {
        _didAutoFocus = true;
        _searchFocus.requestFocus();
        setState(() => _isSearching = true);
      }
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    _searchFocus.dispose();
    super.dispose();
  }

  // ── Search helpers ──

  void _onSearchChanged(String query) {
    if (query.trim().isEmpty) {
      setState(() {
        _searchResults = [];
        _searchLoading = false;
      });
      return;
    }
    setState(() => _searchLoading = true);
    // Debounce is handled by FileSearchBox — here we just do the search.
    ref.read(fileRepoProvider).searchFilesAndContent(query).then((results) {
      if (mounted) {
        setState(() {
          _searchResults = results;
          _searchLoading = false;
        });
      }
    });
  }

  void _enterSearch() => setState(() => _isSearching = true);

  void _exitSearch() {
    _searchController.clear();
    setState(() {
      _isSearching = false;
      _searchResults = [];
      _searchLoading = false;
    });
    _searchFocus.unfocus();
  }

  void _toggleFolder(String path) {
    setState(() {
      if (_expandedFolders.contains(path)) {
        _expandedFolders.remove(path);
      } else {
        _expandedFolders.add(path);
      }
    });
  }

  // ── Action callbacks ──

  Future<void> _onNewFile() async {
    final controller = ref.read(editorControllerProvider.notifier);
    await controller.newUntitledDocument();
    await controller.save();
    ref.invalidate(fileListProvider);
  }

  void _onNewFolder() {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final nameController = TextEditingController();
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: tokens.surfaceElevated,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text('新建文件夹', style: TextStyle(color: tokens.textPrimary)),
        content: TextField(
          controller: nameController,
          autofocus: true,
          style: TextStyle(color: tokens.textPrimary),
          decoration: InputDecoration(
            hintText: '文件夹名称',
            hintStyle: TextStyle(color: tokens.textMuted),
            filled: true,
            fillColor: tokens.searchBg,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: BorderSide.none,
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text('取消', style: TextStyle(color: tokens.textMuted)),
          ),
          TextButton(
            onPressed: () async {
              Navigator.pop(ctx);
              if (nameController.text.isNotEmpty) {
                await ref
                    .read(fileRepoProvider)
                    .createFolder(folderName: nameController.text);
                ref.invalidate(fileListProvider);
              }
            },
            child: Text('创建', style: TextStyle(color: tokens.accent)),
          ),
        ],
      ),
    );
  }

  Future<void> _onSync() async {
    final syncController = ref.read(syncControllerProvider.notifier);
    await syncController.refreshStatus();
    final syncInfo = ref.read(syncControllerProvider).syncInfo;
    if (syncInfo.status == SyncStatus.notConfigured) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('请先在设置中配置远程地址')),
      );
      return;
    }
    await syncController.syncNow();
    ref.invalidate(fileListProvider);
    ref.invalidate(trashListProvider);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('同步完成')),
    );
  }

  // ── File actions (long-press) ──

  void _showFileActions(DocFileNode file) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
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
            borderRadius:
                const BorderRadius.vertical(top: Radius.circular(28)),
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
              if (!file.isFolder && file.relativePath != null)
                _SheetAction(
                  icon: Icons.open_in_new_rounded,
                  label: '打开',
                  tokens: tokens,
                  onTap: () {
                    Navigator.pop(ctx);
                    ref
                        .read(editorControllerProvider.notifier)
                        .openFile(file.relativePath!);
                  },
                ),
              _SheetAction(
                icon: Icons.drive_file_move_outline,
                label: '移动到...',
                tokens: tokens,
                onTap: () {
                  Navigator.pop(ctx);
                  _showMoveSheet(file);
                },
              ),
              _SheetAction(
                icon: Icons.edit_rounded,
                label: '重命名',
                tokens: tokens,
                onTap: () {
                  Navigator.pop(ctx);
                  _showRenameDialog(file);
                },
              ),
              _SheetAction(
                icon: Icons.delete_outline_rounded,
                label: '删除',
                tokens: tokens,
                isDestructive: true,
                onTap: () async {
                  Navigator.pop(ctx);
                  if (file.relativePath != null) {
                    await ref
                        .read(fileRepoProvider)
                        .moveToTrash(relativePath: file.relativePath!);
                    ref.invalidate(fileListProvider);
                    ref.invalidate(trashListProvider);
                    if (ref.read(editorControllerProvider).relativePath ==
                        file.relativePath) {
                      ref
                          .read(editorControllerProvider.notifier)
                          .newUntitledDocument();
                    }
                  }
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _showMoveSheet(DocFileNode file) async {
    final repo = ref.read(fileRepoProvider);
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final folders = await repo.listFolders();
    final currentDir = file.relativePath != null
        ? file.relativePath!
            .split('/')
            .sublist(0, file.relativePath!.split('/').length - 1)
            .join('/')
        : '';
    if (!mounted) return;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      isDismissible: true,
      enableDrag: true,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.black.withValues(alpha: 0.35),
      builder: (ctx) => Container(
        height: MediaQuery.of(context).size.height * 0.5,
        padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
        decoration: BoxDecoration(
          color: tokens.surfaceElevated,
          borderRadius:
              const BorderRadius.vertical(top: Radius.circular(28)),
          border: Border.all(color: tokens.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(
                color: tokens.textMuted,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              '移动到',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w600,
                color: tokens.textPrimary,
              ),
            ),
            const SizedBox(height: 12),
            Expanded(
              child: ListView.builder(
                itemCount: folders.length,
                itemBuilder: (context, index) {
                  final folder = folders[index];
                  final display =
                      folder.isEmpty ? '根目录' : folder;
                  final isCurrent = folder == currentDir;
                  return SizedBox(
                    width: double.infinity,
                    child: InkWell(
                      onTap: isCurrent
                          ? null
                          : () async {
                              Navigator.pop(ctx);
                              try {
                                await repo.move(
                                  sourceRelativePath:
                                      file.relativePath!,
                                  targetFolderRelativePath: folder,
                                );
                                ref.invalidate(fileListProvider);
                                if (!mounted) return;
                                ScaffoldMessenger.of(this.context)
                                    .showSnackBar(
                                  SnackBar(
                                    content: Text('已移动到 $display'),
                                  ),
                                );
                              } catch (e) {
                                if (!mounted) return;
                                ScaffoldMessenger.of(this.context)
                                    .showSnackBar(
                                  SnackBar(content: Text('$e')),
                                );
                              }
                            },
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 14,
                        ),
                        child: Row(
                          children: [
                            Icon(
                              Icons.folder_rounded,
                              color: isCurrent
                                  ? tokens.textMuted
                                  : tokens.accent,
                              size: 20,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                display,
                                style: TextStyle(
                                  fontSize: 16,
                                  color: isCurrent
                                      ? tokens.textMuted
                                      : tokens.textPrimary,
                                ),
                              ),
                            ),
                            if (isCurrent)
                              Text(
                                '当前',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: tokens.textMuted,
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showRenameDialog(DocFileNode file) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final nameController =
        TextEditingController(text: file.name);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: tokens.surfaceElevated,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
        ),
        title: Text(
          '重命名',
          style: TextStyle(color: tokens.textPrimary),
        ),
        content: TextField(
          controller: nameController,
          autofocus: true,
          style: TextStyle(color: tokens.textPrimary),
          decoration: InputDecoration(
            hintText: '输入新名称',
            hintStyle: TextStyle(color: tokens.textMuted),
            filled: true,
            fillColor: tokens.searchBg,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: BorderSide.none,
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(
              '取消',
              style: TextStyle(color: tokens.textMuted),
            ),
          ),
          TextButton(
            onPressed: () async {
              final newName = nameController.text.trim();
              Navigator.pop(ctx);
              if (newName.isEmpty || newName == file.name) return;

              try {
                await ref.read(fileRepoProvider).rename(
                  relativePath: file.relativePath!,
                  newName: newName,
                );
                ref.invalidate(fileListProvider);

                // If the renamed entity contains the currently-open file,
                // update the editor state path so save/open still work.
                if (file.isFolder) {
                  final editorState = ref.read(editorControllerProvider);
                  final currentPath = editorState.relativePath;
                  if (currentPath != null &&
                      currentPath.startsWith('${file.relativePath}/')) {
                    final prefix = file.relativePath!;
                    final oldFolderName = prefix.split('/').last;
                    final newPrefix =
                        '${prefix.substring(0, prefix.length - oldFolderName.length)}$newName';
                    final newCurrentPath =
                        '$newPrefix${currentPath.substring(prefix.length)}';
                    ref
                        .read(editorControllerProvider.notifier)
                        .openFile(newCurrentPath);
                  }
                }
              } catch (e) {
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('重命名失败：$e')),
                  );
                }
              }
            },
            child: Text(
              '确认',
              style: TextStyle(color: tokens.accent),
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    return Container(
      decoration: BoxDecoration(
        color: tokens.drawerBg,
        border:
            Border(right: BorderSide(color: tokens.border, width: 0.5)),
        borderRadius: const BorderRadius.only(
          topRight: Radius.circular(20),
          bottomRight: Radius.circular(20),
        ),
      ),
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // ── Header ──
            _SidebarHeader(tokens: tokens, onCollapse: widget.onCollapse),

            // ── Tab switch ──
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 4),
              child: _TabSwitch(
                activeTab: widget.activeTab,
                onTabChanged: widget.onTabChanged,
                tokens: tokens,
              ),
            ),

            // ── Search bar ──
            FileSearchBox(
              onSearchChanged: _onSearchChanged,
              isSearching: _isSearching,
              onEnterSearch: _enterSearch,
              onExitSearch: _exitSearch,
              searchController: _searchController,
              searchFocus: _searchFocus,
            ),

            // ── Content ──
            Expanded(
              child: _isSearching
                  ? _buildSearchResults(tokens)
                  : widget.activeTab == TabletSidebarTab.files
                      ? _buildFilesPanel(tokens)
                      : OutlinePanel(onItemTap: widget.onOutlineItemTap),
            ),

          ],
        ),
      ),
    );
  }

  Widget _buildFilesPanel(DocThemeTokens tokens) {
    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          QuickActionsPanel(
            onNewFile: _onNewFile,
            onNewFolder: _onNewFolder,
            onSync: _onSync,
            onTrash: () => context.push('/trash'),
            onSettings: () => context.push('/settings'),
          ),
          const SizedBox(height: 8),
          RepaintBoundary(
            child: FileTreePanel(
              expandedFolders: _expandedFolders,
              onToggleFolder: _toggleFolder,
              onFileTap: (file) {
                if (file.relativePath != null) {
                  ref
                      .read(editorControllerProvider.notifier)
                      .openFile(file.relativePath!);
                }
              },
              onFileLongPress: _showFileActions,
              currentRelativePath:
                  ref.watch(editorControllerProvider).relativePath,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSearchResults(DocThemeTokens tokens) {
    if (_searchLoading) {
      return Center(
        child: CircularProgressIndicator(
          color: tokens.accent,
          strokeWidth: 2,
        ),
      );
    }
    if (_searchController.text.trim().isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Text(
            '输入关键词搜索文件和内容',
            style: TextStyle(color: tokens.textMuted, fontSize: 14),
            textAlign: TextAlign.center,
          ),
        ),
      );
    }
    if (_searchResults.isEmpty) {
      return Center(
        child: Text(
          '未找到结果',
          style: TextStyle(color: tokens.textMuted, fontSize: 14),
        ),
      );
    }
    return ListView.builder(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      itemCount: _searchResults.length,
      itemBuilder: (context, index) {
        final r = _searchResults[index];
        return _SearchResultTile(
          result: r,
          tokens: tokens,
          onTap: () {
            if (!r.isFolder) {
              ref
                  .read(editorControllerProvider.notifier)
                  .openFile(r.relativePath);
            }
          },
        );
      },
    );
  }
}

// ── Private sub-widgets ──

class _SidebarHeader extends StatelessWidget {
  final DocThemeTokens tokens;
  final VoidCallback onCollapse;

  const _SidebarHeader({required this.tokens, required this.onCollapse});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 12, 4),
      child: Row(
        children: [
          Text(
            'Doc.',
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w700,
              color: tokens.accent,
            ),
          ),
          const Spacer(),
          GestureDetector(
            onTap: onCollapse,
            child: Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(
                Icons.menu_open_rounded,
                color: tokens.textSecondary,
                size: 22,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _TabSwitch extends StatelessWidget {
  final TabletSidebarTab activeTab;
  final ValueChanged<TabletSidebarTab> onTabChanged;
  final DocThemeTokens tokens;

  const _TabSwitch({
    required this.activeTab,
    required this.onTabChanged,
    required this.tokens,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 40,
      decoration: BoxDecoration(
        color: tokens.searchBg,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          Expanded(
            child: _TabChip(
              label: '文件',
              isActive: activeTab == TabletSidebarTab.files,
              onTap: () => onTabChanged(TabletSidebarTab.files),
              tokens: tokens,
            ),
          ),
          Expanded(
            child: _TabChip(
              label: '大纲',
              isActive: activeTab == TabletSidebarTab.outline,
              onTap: () => onTabChanged(TabletSidebarTab.outline),
              tokens: tokens,
            ),
          ),
        ],
      ),
    );
  }
}

class _TabChip extends StatelessWidget {
  final String label;
  final bool isActive;
  final VoidCallback onTap;
  final DocThemeTokens tokens;

  const _TabChip({
    required this.label,
    required this.isActive,
    required this.onTap,
    required this.tokens,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        margin: const EdgeInsets.all(3),
        decoration: BoxDecoration(
          color: isActive ? tokens.surfaceElevated : Colors.transparent,
          borderRadius: BorderRadius.circular(10),
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          style: TextStyle(
            fontSize: 14,
            fontWeight: isActive ? FontWeight.w600 : FontWeight.w400,
            color: isActive ? tokens.textPrimary : tokens.textMuted,
          ),
        ),
      ),
    );
  }
}

class _SheetAction extends StatelessWidget {
  final IconData icon;
  final String label;
  final DocThemeTokens tokens;
  final bool isDestructive;
  final VoidCallback? onTap;

  const _SheetAction({
    required this.icon,
    required this.label,
    required this.tokens,
    this.isDestructive = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = isDestructive ? Colors.red : tokens.textPrimary;
    return SizedBox(
      width: double.infinity,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          child: Row(
            children: [
              Icon(icon, color: color, size: 22),
              const SizedBox(width: 16),
              Text(
                label,
                style: TextStyle(fontSize: 16, color: color),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SearchResultTile extends StatelessWidget {
  final FileSearchResult result;
  final DocThemeTokens tokens;
  final VoidCallback? onTap;

  const _SearchResultTile({
    required this.result,
    required this.tokens,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    result.isFolder
                        ? Icons.folder_rounded
                        : Icons.description_outlined,
                    color: tokens.accent,
                    size: 16,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      result.fileName,
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w500,
                        color: tokens.textPrimary,
                      ),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ],
              ),
              if (result.snippet != null) ...[
                const SizedBox(height: 6),
                Text(
                  result.snippet!,
                  style: TextStyle(fontSize: 13, color: tokens.textMuted),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
