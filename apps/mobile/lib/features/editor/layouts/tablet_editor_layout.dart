import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/markdown/markdown_outline.dart';
import '../../../core/responsive/responsive_layout.dart';
import '../../../theme/theme_tokens.dart';
import '../editor_controller.dart';
import '../widgets/tablet_document_area.dart';
import '../widgets/tablet_sidebar.dart';
import '../widgets/tablet_sidebar_rail.dart';

/// Dual-pane tablet layout: collapsible sidebar + document area.
///
/// All shared controllers (TextEditingController, ScrollControllers) are
/// owned by [EditorPage] and passed down via constructor.  Tablet-specific
/// UI state (sidebar collapsed, active tab) is also owned by [EditorPage]
/// so it survives orientation changes.
class TabletEditorLayout extends ConsumerStatefulWidget {
  final TextEditingController textController;
  final ScrollController previewScrollController;
  final ScrollController sourceScrollController;
  final void Function(String) onContentChanged;

  /// Whether the tablet sidebar is collapsed to the icon rail.
  final bool sidebarCollapsed;
  final ValueChanged<bool> onSidebarCollapsedChanged;

  /// The currently active tab in the expanded sidebar.
  final TabletSidebarTab activeTab;
  final ValueChanged<TabletSidebarTab> onActiveTabChanged;

  const TabletEditorLayout({
    super.key,
    required this.textController,
    required this.previewScrollController,
    required this.sourceScrollController,
    required this.onContentChanged,
    required this.sidebarCollapsed,
    required this.onSidebarCollapsedChanged,
    required this.activeTab,
    required this.onActiveTabChanged,
  });

  @override
  ConsumerState<TabletEditorLayout> createState() =>
      _TabletEditorLayoutState();
}

class _TabletEditorLayoutState extends ConsumerState<TabletEditorLayout> {
  /// When true, [TabletSidebar] will auto-focus the search field on mount.
  /// Cleared after the sidebar has been built once with this flag.
  bool _focusSearchOnExpand = false;

  void _handleOutlineItemTap(MarkdownOutlineItem item) {
    final editorState = ref.read(editorControllerProvider);
    final content = editorState.content;
    final totalLines = MarkdownOutlineParser.lineCount(content);
    final ratio = (item.line / totalLines).clamp(0.0, 1.0);

    final controller = editorState.mode == EditorMode.preview
        ? widget.previewScrollController
        : widget.sourceScrollController;

    if (!controller.hasClients) return;

    final max = controller.position.maxScrollExtent;
    final target = (max * ratio).clamp(0.0, max);
    controller.animateTo(
      target,
      duration: const Duration(milliseconds: 180),
      curve: Curves.easeOutCubic,
    );
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final editorState = ref.watch(editorControllerProvider);

    final expandedWidth = ResponsiveLayout.sidebarExpandedWidth(context);

    return PopScope(
      canPop: !editorState.isDirty,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        _handleBlockedBack();
      },
      child: Scaffold(
        backgroundColor: tokens.pageBg,
        body: SafeArea(
          left: false,
          right: false,
          bottom: false,
          child: Row(
            children: [
              // ── Sidebar area ──
              // AnimatedContainer animates width between 0 and expandedWidth.
              // OverflowBox prevents RenderFlex overflow during collapse
              // animation (sidebar stays at full expandedWidth for layout
              // while the container clips it visually).
              AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                curve: Curves.easeOutCubic,
                clipBehavior: Clip.hardEdge,
                decoration: const BoxDecoration(),
                width: widget.sidebarCollapsed ? 0 : expandedWidth,
                child: OverflowBox(
                  minWidth: 0,
                  maxWidth: expandedWidth,
                  alignment: Alignment.centerLeft,
                  child: SizedBox(
                    width: expandedWidth,
                    child: TabletSidebar(
                      activeTab: widget.activeTab,
                      onTabChanged: widget.onActiveTabChanged,
                      onCollapse: () {
                        setState(() => _focusSearchOnExpand = false);
                        widget.onSidebarCollapsedChanged(true);
                      },
                      onOutlineItemTap: _handleOutlineItemTap,
                      focusSearchOnExpand: _focusSearchOnExpand,
                    ),
                  ),
                ),
              ),

              // Vertical divider — only when sidebar is open
              if (!widget.sidebarCollapsed)
                Container(
                  width: 0.5,
                  color: tokens.border,
                ),

              // ── Document area ──
              Expanded(
                child: TabletDocumentArea(
                  textController: widget.textController,
                  previewScrollController: widget.previewScrollController,
                  sourceScrollController: widget.sourceScrollController,
                  onContentChanged: widget.onContentChanged,
                  sidebarCollapsed: widget.sidebarCollapsed,
                  onToggleSidebar: () =>
                      widget.onSidebarCollapsedChanged(false),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _handleBlockedBack() async {
    final shouldSave = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('保存更改？'),
        content: const Text('当前文档有未保存更改。返回前要保存吗？'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('放弃'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('保存'),
          ),
        ],
      ),
    );

    if (!mounted || shouldSave == null) return;
    if (shouldSave) {
      final saved =
          await ref.read(editorControllerProvider.notifier).save();
      if (saved == null || !mounted) return;
      ref.invalidate(fileListProvider);
    }
    if (mounted) Navigator.pop(context);
  }
}
