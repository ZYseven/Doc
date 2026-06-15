import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../theme/theme_tokens.dart';
import '../../../data/repositories/file_repository_impl.dart';
import '../../../domain/repositories/git_repository_service.dart';
import '../editor_controller.dart';
import '../../sync/sync_controller.dart';

class FileDrawer extends ConsumerStatefulWidget {
  final VoidCallback? onClose;

  const FileDrawer({super.key, this.onClose});

  @override
  ConsumerState<FileDrawer> createState() => _FileDrawerState();
}

class _FileDrawerState extends ConsumerState<FileDrawer> {
  final _searchController = TextEditingController();
  final _searchFocus = FocusNode();
  bool _isSearching = false;
  List<FileSearchResult> _searchResults = [];
  bool _searchLoading = false;
  Timer? _debounce;
  final Set<String> _expandedFolders = {};

  @override
  void initState() {
    super.initState();
    _expandedFolders.add('');
  }

  @override
  void dispose() {
    _searchController.dispose();
    _searchFocus.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  void _onSearchChanged(String query) {
    _debounce?.cancel();
    if (query.trim().isEmpty) {
      setState(() { _searchResults = []; _searchLoading = false; });
      return;
    }
    setState(() => _searchLoading = true);
    _debounce = Timer(const Duration(milliseconds: 250), () async {
      final results = await ref.read(fileRepoProvider).searchFilesAndContent(query);
      if (mounted) setState(() { _searchResults = results; _searchLoading = false; });
    });
  }

  void _enterSearch() => setState(() => _isSearching = true);

  void _exitSearch() {
    _searchController.clear();
    setState(() { _isSearching = false; _searchResults = []; _searchLoading = false; });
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

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final asyncFiles = ref.watch(fileListProvider);
    final editorState = ref.watch(editorControllerProvider);
    final screenWidth = MediaQuery.of(context).size.width;
    final drawerWidth = (screenWidth * 0.82).clamp(0.0, 420.0);

    return SizedBox(
      width: drawerWidth,
      child: Drawer(
        backgroundColor: tokens.drawerBg,
        elevation: 0,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.only(topRight: Radius.circular(28), bottomRight: Radius.circular(28)),
        ),
        child: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _DrawerHeader(
                tokens: tokens,
                searchController: _searchController,
                searchFocus: _searchFocus,
                isSearching: _isSearching,
                onSearchChanged: _onSearchChanged,
                onEnterSearch: _enterSearch,
                onExitSearch: _exitSearch,
                onClose: widget.onClose,
              ),
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (!_isSearching) _QuickActions(
                        tokens: tokens, ref: ref, onClose: widget.onClose,
                        syncSpinning: ref.watch(syncControllerProvider).isBusy,
                      ),
                      const SizedBox(height: 8),
                      _isSearching
                          ? _buildSearchResults(tokens)
                          : RepaintBoundary(child: _buildFileTree(asyncFiles, editorState, tokens)),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSearchResults(DocThemeTokens tokens) {
    if (_searchLoading) return Center(child: CircularProgressIndicator(color: tokens.accent, strokeWidth: 2));
    if (_searchController.text.trim().isEmpty) {
      return Center(child: Padding(
        padding: const EdgeInsets.all(32),
        child: Text('输入关键词搜索文件和内容', style: TextStyle(color: tokens.textMuted, fontSize: 14), textAlign: TextAlign.center),
      ));
    }
    if (_searchResults.isEmpty) return Center(child: Text('未找到结果', style: TextStyle(color: tokens.textMuted, fontSize: 14)));
    return ListView.builder(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      itemCount: _searchResults.length,
      itemBuilder: (context, index) {
        final r = _searchResults[index];
        return _SearchResultItem(result: r, tokens: tokens, onTap: () {
          if (!r.isFolder) {
            ref.read(editorControllerProvider.notifier).openFile(r.relativePath);
            widget.onClose?.call();
          }
        });
      },
    );
  }

  Widget _buildFileTree(AsyncValue<List<DocFileNode>> asyncFiles, EditorState editorState, DocThemeTokens tokens) {
    return asyncFiles.when(
      data: (files) {
        if (files.isEmpty) {
          return Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.article_outlined, size: 40, color: tokens.textMuted),
                const SizedBox(height: 12),
                Text('暂无文件', style: TextStyle(color: tokens.textSecondary, fontSize: 16, fontWeight: FontWeight.w500)),
                const SizedBox(height: 4),
                Text('点击新建开始写作', style: TextStyle(color: tokens.textMuted, fontSize: 13)),
              ],
            ),
          );
        }
        final fileCount = files.where((f) => !f.isFolder).length;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(28, 8, 28, 4),
              child: Row(
                children: [
                  Text('文件', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: tokens.textSecondary)),
                  const Spacer(),
                  Text('$fileCount 个文件', style: TextStyle(fontSize: 13, color: tokens.textMuted)),
                ],
              ),
            ),
            ListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                itemCount: files.length,
                itemBuilder: (context, index) => _buildNode(files[index], 0, editorState, tokens),
            ),
          ],
        );
      },
      loading: () => Center(child: CircularProgressIndicator(color: tokens.accent, strokeWidth: 2)),
      error: (e, _) => Center(child: Text('加载失败', style: TextStyle(color: tokens.textMuted, fontSize: 14))),
    );
  }

  Widget _buildNode(DocFileNode node, int depth, EditorState editorState, DocThemeTokens tokens) {
    if (node.isFolder) {
      final isExpanded = _expandedFolders.contains(node.relativePath ?? node.name);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _FileItem(
            file: node,
            isCurrent: false,
            tokens: tokens,
            depth: depth,
            isExpanded: isExpanded,
            onTap: () => _toggleFolder(node.relativePath ?? node.name),
            onLongPress: () => _showFileActions(node),
          ),
          if (isExpanded) ...[
            if (node.children.isEmpty)
              Padding(
                padding: EdgeInsets.only(left: (depth + 1) * 20.0 + 14),
                child: Text('空文件夹', style: TextStyle(fontSize: 13, color: tokens.textMuted)),
              )
            else
              for (final child in node.children)
                _buildNode(child, depth + 1, editorState, tokens),
          ],
        ],
      );
    }
    final isCurrent = node.relativePath == editorState.relativePath;
    return _FileItem(
      file: node,
      isCurrent: isCurrent,
      tokens: tokens,
      depth: depth,
      onTap: () {
        if (node.relativePath != null) {
          ref.read(editorControllerProvider.notifier).openFile(node.relativePath!);
          widget.onClose?.call();
        }
      },
      onLongPress: () => _showFileActions(node),
    );
  }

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
            borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
            border: Border.all(color: tokens.border),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
              const SizedBox(height: 20),
              if (!file.isFolder && file.relativePath != null)
                _SheetAction(icon: Icons.open_in_new_rounded, label: '打开', tokens: tokens, onTap: () {
                  Navigator.pop(ctx);
                  ref.read(editorControllerProvider.notifier).openFile(file.relativePath!);
                  widget.onClose?.call();
                }),
              _SheetAction(icon: Icons.drive_file_move_outline, label: '移动到...', tokens: tokens, onTap: () {
                Navigator.pop(ctx);
                _showMoveSheet(file);
              }),
              _SheetAction(icon: Icons.edit_rounded, label: '重命名', tokens: tokens, onTap: () {
                Navigator.pop(ctx);
                _showRenameDialog(file);
              }),
              _SheetAction(icon: Icons.delete_outline_rounded, label: '删除', tokens: tokens, isDestructive: true, onTap: () async {
                Navigator.pop(ctx);
                if (file.relativePath != null) {
                  await ref.read(fileRepoProvider).moveToTrash(relativePath: file.relativePath!);
                  ref.invalidate(fileListProvider);
                  ref.invalidate(trashListProvider);
                  if (ref.read(editorControllerProvider).relativePath == file.relativePath) {
                    ref.read(editorControllerProvider.notifier).newUntitledDocument();
                  }
                }
              }),
            ],
          ),
        ),
      ),
    );
  }

  void _showMoveSheet(DocFileNode file) async {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final repo = ref.read(fileRepoProvider);
    final folders = await repo.listFolders();
    final currentDir = file.relativePath != null
        ? file.relativePath!.split('/').sublist(0, file.relativePath!.split('/').length - 1).join('/')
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
          borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
          border: Border.all(color: tokens.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
            const SizedBox(height: 16),
            Text('移动到', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
            const SizedBox(height: 12),
            Expanded(
              child: ListView.builder(
                itemCount: folders.length,
                itemBuilder: (context, index) {
                  final folder = folders[index];
                  final display = folder.isEmpty ? '根目录' : folder;
                  final isCurrent = folder == currentDir;
                  return SizedBox(
                    width: double.infinity,
                    child: InkWell(
                      onTap: isCurrent ? null : () async {
                        Navigator.pop(ctx);
                        try {
                          await repo.move(sourceRelativePath: file.relativePath!, targetFolderRelativePath: folder);
                          ref.invalidate(fileListProvider);
                          if (!mounted) return;
                          ScaffoldMessenger.of(this.context).showSnackBar(SnackBar(content: Text('已移动到 $display')));
                        } catch (e) {
                          if (!mounted) return;
                          ScaffoldMessenger.of(this.context).showSnackBar(SnackBar(content: Text('$e')));
                        }
                      },
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                        child: Row(
                          children: [
                            Icon(Icons.folder_rounded, color: isCurrent ? tokens.textMuted : tokens.accent, size: 20),
                            const SizedBox(width: 12),
                            Expanded(child: Text(display, style: TextStyle(fontSize: 16, color: isCurrent ? tokens.textMuted : tokens.textPrimary))),
                            if (isCurrent) Text('当前', style: TextStyle(fontSize: 12, color: tokens.textMuted)),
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
    final controller = TextEditingController(text: file.name);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: tokens.surfaceElevated,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text('重命名', style: TextStyle(color: tokens.textPrimary)),
        content: TextField(
          controller: controller,
          autofocus: true,
          style: TextStyle(color: tokens.textPrimary),
          decoration: InputDecoration(
            hintText: '输入新名称',
            hintStyle: TextStyle(color: tokens.textMuted),
            filled: true,
            fillColor: tokens.searchBg,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text('取消', style: TextStyle(color: tokens.textMuted))),
          TextButton(
            onPressed: () async {
              Navigator.pop(ctx);
              if (file.relativePath != null && controller.text.isNotEmpty) {
                try {
                  await ref.read(fileRepoProvider).rename(relativePath: file.relativePath!, newName: controller.text);
                  ref.invalidate(fileListProvider);
                  final state = ref.read(editorControllerProvider);
                  if (state.relativePath == file.relativePath) {
                    ref.read(editorControllerProvider.notifier).renameCurrentFile(controller.text);
                  }
                } catch (e) {
                  if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
                }
              }
            },
            child: Text('确认', style: TextStyle(color: tokens.accent)),
          ),
        ],
      ),
    );
  }
}

class _DrawerHeader extends StatelessWidget {
  final DocThemeTokens tokens;
  final TextEditingController searchController;
  final FocusNode searchFocus;
  final bool isSearching;
  final ValueChanged<String> onSearchChanged;
  final VoidCallback onEnterSearch;
  final VoidCallback onExitSearch;
  final VoidCallback? onClose;

  const _DrawerHeader({
    required this.tokens, required this.searchController, required this.searchFocus,
    required this.isSearching, required this.onSearchChanged,
    required this.onEnterSearch, required this.onExitSearch,
    this.onClose,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(28, 20, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text('Doc.', style: TextStyle(fontSize: 32, fontWeight: FontWeight.w700, color: tokens.textPrimary)),
              const Spacer(),
              GestureDetector(
                onTap: () => onClose?.call(),
                child: Container(width: 44, height: 44, decoration: BoxDecoration(color: tokens.hoverBg, shape: BoxShape.circle), child: Icon(Icons.close_rounded, color: tokens.textSecondary, size: 20)),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Container(
            height: 48, padding: const EdgeInsets.symmetric(horizontal: 16),
            decoration: BoxDecoration(color: tokens.searchBg, borderRadius: BorderRadius.circular(24), border: Border.all(color: tokens.border)),
            child: Row(
              children: [
                Icon(Icons.search_rounded, color: tokens.textMuted, size: 18),
                const SizedBox(width: 10),
                Expanded(
                  child: TextField(
                    controller: searchController, focusNode: searchFocus,
                    onChanged: onSearchChanged, onTap: onEnterSearch,
                    style: TextStyle(color: tokens.textPrimary, fontSize: 15),
                    decoration: InputDecoration(border: InputBorder.none, hintText: '搜索文件...', hintStyle: TextStyle(color: tokens.textMuted, fontSize: 15)),
                  ),
                ),
                if (isSearching) GestureDetector(onTap: onExitSearch, child: Icon(Icons.close_rounded, color: tokens.textMuted, size: 16)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  final DocThemeTokens tokens;
  final WidgetRef ref;
  final VoidCallback? onClose;
  final bool syncSpinning;
  const _QuickActions({required this.tokens, required this.ref, this.onClose, this.syncSpinning = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
      child: Column(
        children: [
          _MenuAction(icon: Icons.add_rounded, label: '新建文件', tokens: tokens, onTap: () async {
            await ref.read(editorControllerProvider.notifier).newUntitledDocument();
            await ref.read(editorControllerProvider.notifier).save();
            ref.invalidate(fileListProvider);
            if (context.mounted) onClose?.call();
          }),
          _MenuAction(icon: Icons.create_new_folder_rounded, label: '新建文件夹', tokens: tokens, onTap: () {
            _showNewFolderDialog(context, ref);
          }),
          _MenuAction(icon: Icons.sync_rounded, label: '同步', tokens: tokens,
            spinning: syncSpinning,
            onTap: () async {
            onClose?.call();
            final syncController = ref.read(syncControllerProvider.notifier);
            await syncController.refreshStatus();
            final syncInfo = ref.read(syncControllerProvider).syncInfo;
            if (syncInfo.status == SyncStatus.notConfigured) {
              if (!context.mounted) return;
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('请先在设置中配置远程地址')));
              return;
            }
            await syncController.syncNow();
            ref.invalidate(fileListProvider);
            ref.invalidate(trashListProvider);
            if (!context.mounted) return;
            ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('同步完成')));
          }),
          _MenuAction(icon: Icons.delete_outline_rounded, label: '回收站', tokens: tokens, onTap: () {
            onClose?.call();
            context.push('/trash');
          }),
          _MenuAction(icon: Icons.settings_outlined, label: '设置', tokens: tokens, onTap: () {
            onClose?.call();
            context.push('/settings');
          }),
        ],
      ),
    );
  }

  void _showNewFolderDialog(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final controller = TextEditingController();
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: tokens.surfaceElevated,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text('新建文件夹', style: TextStyle(color: tokens.textPrimary)),
        content: TextField(
          controller: controller, autofocus: true,
          style: TextStyle(color: tokens.textPrimary),
          decoration: InputDecoration(hintText: '文件夹名称', hintStyle: TextStyle(color: tokens.textMuted), filled: true, fillColor: tokens.searchBg, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none)),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text('取消', style: TextStyle(color: tokens.textMuted))),
          TextButton(onPressed: () async {
            Navigator.pop(ctx);
            if (controller.text.isNotEmpty) {
              await ref.read(fileRepoProvider).createFolder(folderName: controller.text);
              ref.invalidate(fileListProvider);
            }
          }, child: Text('创建', style: TextStyle(color: tokens.accent))),
        ],
      ),
    );
  }
}

class _MenuAction extends StatefulWidget {
  final IconData icon;
  final String label;
  final DocThemeTokens tokens;
  final VoidCallback? onTap;
  final bool spinning;
  const _MenuAction({required this.icon, required this.label, required this.tokens, this.onTap, this.spinning = false});
  @override
  State<_MenuAction> createState() => _MenuActionState();
}

class _MenuActionState extends State<_MenuAction>
    with SingleTickerProviderStateMixin {
  bool _isHovered = false;
  late final AnimationController _spinController;

  @override
  void initState() {
    super.initState();
    _spinController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 700),
    );
    if (widget.spinning) _spinController.repeat();
  }

  @override
  void didUpdateWidget(_MenuAction oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.spinning && !_spinController.isAnimating) {
      _spinController.repeat();
    } else if (!widget.spinning && _spinController.isAnimating) {
      _spinController.stop();
      _spinController.reset();
    }
  }

  @override
  void dispose() {
    _spinController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final iconWidget = widget.spinning
        ? RotationTransition(
            turns: _spinController,
            child: Icon(widget.icon, color: widget.tokens.textSecondary, size: 22),
          )
        : Icon(widget.icon, color: widget.tokens.textSecondary, size: 22);

    return GestureDetector(
      onTap: widget.onTap,
      onTapDown: (_) => setState(() => _isHovered = true),
      onTapUp: (_) => setState(() => _isHovered = false),
      onTapCancel: () => setState(() => _isHovered = false),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 120), height: 52,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        decoration: BoxDecoration(color: _isHovered ? widget.tokens.hoverBg : Colors.transparent, borderRadius: BorderRadius.circular(14)),
        child: Row(children: [
          iconWidget,
          const SizedBox(width: 14),
          Text(widget.label, style: TextStyle(fontSize: 17, color: widget.tokens.textPrimary)),
        ]),
      ),
    );
  }
}

class _FileItem extends StatefulWidget {
  final DocFileNode file;
  final bool isCurrent;
  final DocThemeTokens tokens;
  final int depth;
  final bool isExpanded;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  const _FileItem({required this.file, required this.isCurrent, required this.tokens, this.depth = 0, this.isExpanded = false, this.onTap, this.onLongPress});
  @override
  State<_FileItem> createState() => _FileItemState();
}

class _FileItemState extends State<_FileItem> {
  bool _isHovered = false;
  @override
  Widget build(BuildContext context) {
    final isCurrent = widget.isCurrent;
    return GestureDetector(
      onTap: widget.onTap,
      onLongPress: widget.onLongPress,
      onTapDown: (_) => setState(() => _isHovered = true),
      onTapUp: (_) => setState(() => _isHovered = false),
      onTapCancel: () => setState(() => _isHovered = false),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 120), height: 52,
        margin: const EdgeInsets.symmetric(vertical: 1),
        padding: EdgeInsets.only(left: 14.0 + widget.depth * 20, right: 14),
        decoration: BoxDecoration(
          color: isCurrent ? widget.tokens.accentSoft : (_isHovered ? widget.tokens.hoverBg : Colors.transparent),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(children: [
          if (widget.file.isFolder)
            Icon(widget.isExpanded ? Icons.expand_more : Icons.chevron_right_rounded, color: widget.tokens.textMuted, size: 18)
          else
            const SizedBox(width: 18),
          const SizedBox(width: 8),
          Icon(widget.file.isFolder ? Icons.folder_rounded : Icons.description_outlined, color: isCurrent ? widget.tokens.accent : (widget.file.isFolder ? widget.tokens.accent : widget.tokens.textMuted), size: 18),
          const SizedBox(width: 12),
          Expanded(child: Text(widget.file.name, style: TextStyle(fontSize: 16, fontWeight: isCurrent ? FontWeight.w600 : FontWeight.w400, color: isCurrent ? widget.tokens.accent : widget.tokens.textPrimary), overflow: TextOverflow.ellipsis)),
        ]),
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
  const _SheetAction({required this.icon, required this.label, required this.tokens, this.isDestructive = false, this.onTap});
  @override
  Widget build(BuildContext context) {
    final color = isDestructive ? Colors.red : tokens.textPrimary;
    return SizedBox(
      width: double.infinity,
      child: InkWell(onTap: onTap, borderRadius: BorderRadius.circular(16),
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16), child: Row(children: [Icon(icon, color: color, size: 22), const SizedBox(width: 16), Text(label, style: TextStyle(fontSize: 16, color: color))]))),
    );
  }
}

class _SearchResultItem extends StatelessWidget {
  final FileSearchResult result;
  final DocThemeTokens tokens;
  final VoidCallback? onTap;
  const _SearchResultItem({required this.result, required this.tokens, this.onTap});
  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: InkWell(onTap: onTap, borderRadius: BorderRadius.circular(12),
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(result.isFolder ? Icons.folder_rounded : Icons.description_outlined, color: tokens.accent, size: 16),
              const SizedBox(width: 8),
              Expanded(child: Text(result.fileName, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500, color: tokens.textPrimary), overflow: TextOverflow.ellipsis)),
            ]),
            if (result.snippet != null) ...[const SizedBox(height: 6), Text(result.snippet!, style: TextStyle(fontSize: 13, color: tokens.textMuted), maxLines: 2, overflow: TextOverflow.ellipsis)],
          ]),
        ),
      ),
    );
  }
}
