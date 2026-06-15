import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../theme/theme_tokens.dart';
import '../editor_controller.dart';
import '../widgets/editor_top_bar.dart';
import '../widgets/file_drawer.dart';
import '../widgets/markdown_preview.dart';
import '../widgets/markdown_source_editor.dart';

/// Phone (and portrait-tablet) single-column layout extracted from
/// [EditorPage].  Owns all phone-specific UI state: drawer animation,
/// top-bar scroll-hide, and drawer open/close.
///
/// Shared controllers (TextEditingController, ScrollControllers) are owned
/// by [EditorPage] and passed in via constructor so they survive orientation
/// changes.
class PhoneEditorLayout extends ConsumerStatefulWidget {
  final TextEditingController controller;
  final ScrollController previewScrollController;
  final ScrollController sourceScrollController;
  final void Function(String) onContentChanged;
  final bool allowPop;
  final ValueChanged<bool> onAllowPopChanged;
  final Future<void> Function() onHandleBlockedBack;

  const PhoneEditorLayout({
    super.key,
    required this.controller,
    required this.previewScrollController,
    required this.sourceScrollController,
    required this.onContentChanged,
    required this.allowPop,
    required this.onAllowPopChanged,
    required this.onHandleBlockedBack,
  });

  @override
  ConsumerState<PhoneEditorLayout> createState() => _PhoneEditorLayoutState();
}

class _PhoneEditorLayoutState extends ConsumerState<PhoneEditorLayout>
    with TickerProviderStateMixin {
  String _lastSyncedContent = '';
  String _lastSyncedPath = '';

  // Drawer
  bool _drawerOpen = false;
  late final AnimationController _drawerController;
  late final Animation<double> _drawerAnimation;

  // Scroll-aware top bar
  bool _topBarVisible = true;
  bool _isProgrammaticScroll = false;
  static const double _scrollHideThreshold = 40.0;

  // New file tracking
  String? _lastRelativePath;

  @override
  void initState() {
    super.initState();
    _drawerController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 220),
    );
    _drawerAnimation = CurvedAnimation(
      parent: _drawerController,
      curve: Curves.easeOutCubic,
    );
    _drawerController.addListener(() {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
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
    return mode == EditorMode.preview
        ? widget.previewScrollController
        : widget.sourceScrollController;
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
    final nextMode = currentMode == EditorMode.preview
        ? EditorMode.source
        : EditorMode.preview;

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

  void _syncController(String content, String? path) {
    if (_lastSyncedPath != path) {
      _lastSyncedPath = path ?? '';
      _lastSyncedContent = content;
      widget.controller.text = content;
      return;
    }
    if (_lastSyncedContent != content) {
      _lastSyncedContent = content;
      final pos = widget.controller.selection;
      widget.controller.text = content;
      if (pos.isValid && pos.end <= content.length) {
        widget.controller.selection = pos;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final editorState = ref.watch(editorControllerProvider);
    final screenWidth = MediaQuery.of(context).size.width;
    final drawerWidth = (screenWidth * 0.82).clamp(0.0, 340.0);

    if (editorState.mode == EditorMode.source &&
        editorState.relativePath != null) {
      _syncController(editorState.content, editorState.relativePath);
    }

    // ── Reset scroll positions when opening a new file ──
    if (_lastRelativePath != editorState.relativePath) {
      _lastRelativePath = editorState.relativePath;
      _isProgrammaticScroll = true;
      if (widget.previewScrollController.hasClients) {
        widget.previewScrollController.jumpTo(0);
      }
      if (widget.sourceScrollController.hasClients) {
        widget.sourceScrollController.jumpTo(0);
      }
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _isProgrammaticScroll = false;
      });
    }

    final mainContent = NotificationListener<ScrollNotification>(
      onNotification: (notification) {
        // Only handle vertical scroll at root depth — skip table/code
        // horizontal scroll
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
              controller: widget.controller,
              onChanged: widget.onContentChanged,
              fontSize: editorState.fontSize,
              monospace: editorState.monospaceEnabled,
              scrollController: widget.sourceScrollController,
            )
          else
            RepaintBoundary(
              child: MarkdownPreview(
                content: editorState.content,
                fontSize: editorState.fontSize,
                scrollController: widget.previewScrollController,
              ),
            ),
          // Top bar — floating, only it uses SafeArea for status bar
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              bottom: false,
              child: AnimatedSlide(
                offset:
                    _topBarVisible ? Offset.zero : const Offset(0, -1.2),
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
      canPop: widget.allowPop ||
          (!editorState.isDirty && !_drawerOpen),
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_drawerOpen) {
          _closeDrawer();
          return;
        }
        widget.onHandleBlockedBack();
      },
      child: Scaffold(
        backgroundColor: tokens.pageBg,
        body: Stack(
          children: [
            // Main content + dismiss mask — pushed right together when drawer
            // opens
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
                              color: Colors.black.withValues(
                                alpha: 0.18 * _drawerAnimation.value,
                              ),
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
              top: 0,
              bottom: 0,
              width: drawerWidth,
              child: AnimatedBuilder(
                animation: _drawerAnimation,
                builder: (context, child) {
                  return Transform.translate(
                    offset: Offset(
                      -drawerWidth * (1 - _drawerAnimation.value),
                      0,
                    ),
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
