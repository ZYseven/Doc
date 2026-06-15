import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/responsive/responsive_layout.dart';
import 'editor_controller.dart';
import 'layouts/phone_editor_layout.dart';
import 'layouts/tablet_editor_layout.dart';
import 'widgets/tablet_sidebar_rail.dart'; // for TabletSidebarTab

/// Root editor screen that dispatches between phone and tablet layouts
/// based on screen size and orientation.
///
/// Shared controllers ([TextEditingController], [ScrollController]s) are
/// owned here so they survive orientation changes.  Tablet-specific UI
/// state (sidebar collapsed, active tab) is kept in memory — it also
/// survives orientation changes because [EditorPage] is not disposed
/// during a rotation.
class EditorPage extends ConsumerStatefulWidget {
  const EditorPage({super.key});

  @override
  ConsumerState<EditorPage> createState() => _EditorPageState();
}

class _EditorPageState extends ConsumerState<EditorPage> {
  // ── Shared controllers (persist across orientation changes) ──
  late final TextEditingController _controller = TextEditingController();
  final ScrollController _previewScrollController = ScrollController();
  final ScrollController _sourceScrollController = ScrollController();

  // ── Sync / dirty / back state (shared) ──
  String _lastSyncedContent = '';
  String _lastSyncedPath = '';
  String? _lastRelativePath;
  bool _handlingBack = false;
  bool _allowPop = false;

  // ── Tablet-specific UI state (memory-only) ──
  bool _tabletSidebarCollapsed = false;
  TabletSidebarTab _activeTabletSidebarTab = TabletSidebarTab.files;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(editorControllerProvider.notifier).initialize();
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    _previewScrollController.dispose();
    _sourceScrollController.dispose();
    super.dispose();
  }

  // ── Shared helpers ──

  void _syncController(String content, String? path) {
    if (_lastSyncedPath != path) {
      _lastSyncedPath = path ?? '';
      _lastSyncedContent = content;
      _controller.text = content;
      return;
    }
    if (_lastSyncedContent != content) {
      _lastSyncedContent = content;
      final pos = _controller.selection;
      _controller.text = content;
      if (pos.isValid && pos.end <= content.length) {
        _controller.selection = pos;
      }
    }
  }

  Future<void> _handleBlockedBack() async {
    if (_handlingBack) return;
    _handlingBack = true;
    try {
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
      setState(() => _allowPop = true);
      Navigator.pop(context);
    } finally {
      _handlingBack = false;
    }
  }

  void _onContentChanged(String text) {
    _lastSyncedContent = text;
    ref.read(editorControllerProvider.notifier).updateContent(text);
  }

  @override
  Widget build(BuildContext context) {
    final editorState = ref.watch(editorControllerProvider);

    // Sync controller in source mode
    if (editorState.mode == EditorMode.source &&
        editorState.relativePath != null) {
      _syncController(editorState.content, editorState.relativePath);
    }

    // Reset scroll on file change
    if (_lastRelativePath != editorState.relativePath) {
      _lastRelativePath = editorState.relativePath;
      if (_previewScrollController.hasClients) {
        _previewScrollController.jumpTo(0);
      }
      if (_sourceScrollController.hasClients) {
        _sourceScrollController.jumpTo(0);
      }
    }

    // ── Responsive dispatch ──
    final useTablet = ResponsiveLayout.useTabletLayout(context);

    if (useTablet) {
      return TabletEditorLayout(
        textController: _controller,
        previewScrollController: _previewScrollController,
        sourceScrollController: _sourceScrollController,
        onContentChanged: _onContentChanged,
        sidebarCollapsed: _tabletSidebarCollapsed,
        onSidebarCollapsedChanged: (v) =>
            setState(() => _tabletSidebarCollapsed = v),
        activeTab: _activeTabletSidebarTab,
        onActiveTabChanged: (v) =>
            setState(() => _activeTabletSidebarTab = v),
      );
    }

    return PhoneEditorLayout(
      controller: _controller,
      previewScrollController: _previewScrollController,
      sourceScrollController: _sourceScrollController,
      onContentChanged: _onContentChanged,
      allowPop: _allowPop,
      onAllowPopChanged: (v) => setState(() => _allowPop = v),
      onHandleBlockedBack: _handleBlockedBack,
    );
  }
}
