import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../theme/theme_tokens.dart';
import 'editor_controller.dart';
import 'widgets/editor_top_bar.dart';
import 'widgets/markdown_preview.dart';
import 'widgets/markdown_source_editor.dart';
import 'widgets/file_drawer.dart';

class EditorPage extends ConsumerStatefulWidget {
  const EditorPage({super.key});

  @override
  ConsumerState<EditorPage> createState() => _EditorPageState();
}

class _EditorPageState extends ConsumerState<EditorPage> with TickerProviderStateMixin {
  late TextEditingController _controller;
  String _lastSyncedContent = '';
  String _lastSyncedPath = '';
  bool _handlingBack = false;
  bool _allowPop = false;

  // Drawer
  bool _drawerOpen = false;
  late final AnimationController _drawerController;
  late final Animation<double> _drawerAnimation;

  // Separate scroll controllers per mode
  final ScrollController _previewScrollController = ScrollController();
  final ScrollController _sourceScrollController = ScrollController();

  // Scroll-aware top bar
  bool _topBarVisible = true;
  bool _isProgrammaticScroll = false;
  static const double _scrollHideThreshold = 40.0;

  // New file tracking
  String? _lastRelativePath;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController();
    _drawerController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 220),
    );
    _drawerAnimation = CurvedAnimation(parent: _drawerController, curve: Curves.easeOutCubic);
    _drawerController.addListener(() {
      if (mounted) setState(() {});
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(editorControllerProvider.notifier).initialize();
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    _previewScrollController.dispose();
    _sourceScrollController.dispose();
    _drawerController.dispose();
    super.dispose();
  }

  // ── Top bar hide/show — axis/depth filtered, programmatic-scroll guarded ──

  void _onScroll(ScrollUpdateNotification notification) {
    if (_isProgrammaticScroll) return;
    if (!mounted) return;

    final offset = notification.metrics.pixels;
    final delta = notification.scrollDelta ?? 0;

    // At top: always show
    if (offset <= 4) {
      if (!_topBarVisible) setState(() => _topBarVisible = true);
      return;
    }

    // Threshold-based: scroll down past threshold → hide
    if (delta > 8 && _topBarVisible && offset > _scrollHideThreshold) {
      setState(() => _topBarVisible = false);
    }
    // Threshold-based: scroll up → show
    else if (delta < -8 && !_topBarVisible) {
      setState(() => _topBarVisible = true);
    }
  }

  ScrollController _getActiveController(EditorMode mode) {
    return mode == EditorMode.preview ? _previewScrollController : _sourceScrollController;
  }

  double _readScrollRatio(ScrollController controller) {
    if (!controller.hasClients) return 0;
    final max = controller.position.maxScrollExtent;
    if (max <= 0) return 0;
    return (controller.offset / max).clamp(0.0, 1.0);
  }

  void _switchModePreserveScroll() {
    final editorState = ref.read(editorControllerProvider);
    final currentMode = editorState.mode;
    final nextMode = currentMode == EditorMode.preview ? EditorMode.source : EditorMode.preview;

    final currentController = _getActiveController(currentMode);
    final targetController = _getActiveController(nextMode);

    // Read current ratio from the controller we're leaving
    final ratio = _readScrollRatio(currentController);

    // Toggle mode immediately
    ref.read(editorControllerProvider.notifier).toggleMode();

    // Restore same ratio on the target controller after layout
    if (ratio > 0) {
      _isProgrammaticScroll = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || !targetController.hasClients) {
          _isProgrammaticScroll = false;
          return;
        }
        final max = targetController.position.maxScrollExtent;
        targetController.jumpTo((max * ratio).clamp(0.0, max));
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _isProgrammaticScroll = false;
        });
      });
    }
  }

  // ── Drawer ──

  void _openDrawer() {
    if (!mounted) return;
    _drawerController.forward();
    setState(() => _drawerOpen = true);
  }

  void _closeDrawer() {
    if (!mounted) return;
    _drawerController.reverse();
    setState(() => _drawerOpen = false);
  }

  void _toggleDrawer() {
    if (_drawerOpen) {
      _closeDrawer();
    } else {
      _openDrawer();
    }
  }

  // ── Dirty back handling ──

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
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('放弃')),
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('取消')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('保存')),
          ],
        ),
      );

      if (!mounted || shouldSave == null) return;
      if (shouldSave) {
        final saved = await ref.read(editorControllerProvider.notifier).save();
        if (saved == null || !mounted) return;
        ref.invalidate(fileListProvider);
      }
      setState(() => _allowPop = true);
      Navigator.pop(context);
    } finally {
      _handlingBack = false;
    }
  }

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

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final editorState = ref.watch(editorControllerProvider);
    final screenWidth = MediaQuery.of(context).size.width;
    final drawerWidth = (screenWidth * 0.82).clamp(0.0, 340.0);

    if (editorState.mode == EditorMode.source && editorState.relativePath != null) {
      _syncController(editorState.content, editorState.relativePath);
    }

    if (editorState.isLoading) {
      return Scaffold(backgroundColor: tokens.pageBg, body: Center(child: CircularProgressIndicator(color: tokens.accent)));
    }

    // ── Reset scroll positions when opening a new file ──
    if (_lastRelativePath != editorState.relativePath) {
      _lastRelativePath = editorState.relativePath;
      _isProgrammaticScroll = true;
      if (_previewScrollController.hasClients) _previewScrollController.jumpTo(0);
      if (_sourceScrollController.hasClients) _sourceScrollController.jumpTo(0);
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _isProgrammaticScroll = false;
      });
    }

    final mainContent = NotificationListener<ScrollNotification>(
      onNotification: (notification) {
        // Only handle vertical scroll at root depth — skip table/code horizontal scroll
        if (notification.depth != 0) return false;
        if (notification.metrics.axis != Axis.vertical) return false;
        if (notification is ScrollUpdateNotification) {
          _onScroll(notification);
        }
        return false;
      },
      child: Stack(
        children: [
          // Content — edge-to-edge, no SafeArea
          if (editorState.mode == EditorMode.source)
            MarkdownSourceEditor(
              controller: _controller,
              onChanged: (text) {
                _lastSyncedContent = text;
                ref.read(editorControllerProvider.notifier).updateContent(text);
              },
              fontSize: editorState.fontSize,
              monospace: editorState.monospaceEnabled,
              scrollController: _sourceScrollController,
            )
          else
            RepaintBoundary(
              child: MarkdownPreview(
                content: editorState.content,
                fontSize: editorState.fontSize,
                scrollController: _previewScrollController,
              ),
            ),
          // Top bar — floating, only it uses SafeArea for status bar
          Positioned(
            top: 0, left: 0, right: 0,
            child: SafeArea(
              bottom: false,
              child: AnimatedSlide(
                offset: _topBarVisible ? Offset.zero : const Offset(0, -1.2),
                duration: const Duration(milliseconds: 180),
                curve: Curves.easeOutCubic,
                child: AnimatedOpacity(
                  opacity: _topBarVisible ? 1.0 : 0.0,
                  duration: const Duration(milliseconds: 140),
                  child: IgnorePointer(
                    ignoring: !_topBarVisible,
                    child: RepaintBoundary(
                      child: EditorTopBar(
                        fileName: editorState.displayName,
                        onMenuTap: _toggleDrawer,
                        onToggleMode: _switchModePreserveScroll,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );

    return PopScope(
      canPop: _allowPop || (!editorState.isDirty && !_drawerOpen),
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_drawerOpen) {
          _closeDrawer();
          return;
        }
        _handleBlockedBack();
      },
      child: Scaffold(
        backgroundColor: tokens.pageBg,
        body: Stack(
          children: [
            // Main content + dismiss mask — pushed right together when drawer opens
            AnimatedBuilder(
              animation: _drawerAnimation,
              builder: (context, child) {
                return Transform.translate(
                  offset: Offset(drawerWidth * _drawerAnimation.value, 0),
                  child: Stack(
                    children: [
                      child!,
                      // Mask on top of pushed content
                      if (_drawerAnimation.value > 0.01)
                        Positioned.fill(
                          child: GestureDetector(
                            onTap: _closeDrawer,
                            behavior: HitTestBehavior.translucent,
                            child: Container(
                              color: Colors.black.withValues(alpha: 0.18 * _drawerAnimation.value),
                            ),
                          ),
                        ),
                    ],
                  ),
                );
              },
              child: mainContent,
            ),
            // Drawer — slides in from left
            Positioned(
              top: 0, bottom: 0,
              width: drawerWidth,
              child: AnimatedBuilder(
                animation: _drawerAnimation,
                builder: (context, child) {
                  return Transform.translate(
                    offset: Offset(-drawerWidth * (1 - _drawerAnimation.value), 0),
                    child: child,
                  );
                },
                child: FileDrawer(onClose: _closeDrawer),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
