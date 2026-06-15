import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/responsive/responsive_breakpoints.dart';
import '../editor_controller.dart';
import 'editor_top_bar.dart';
import 'markdown_preview.dart';
import 'markdown_source_editor.dart';

/// Right-side document area for the tablet layout.
///
/// Centres the preview / source editor within [ResponsiveBreakpoints.tabletMaxContentWidth]
/// and overlays a floating top bar that is always visible.
class TabletDocumentArea extends ConsumerStatefulWidget {
  final TextEditingController textController;
  final ScrollController previewScrollController;
  final ScrollController sourceScrollController;
  final void Function(String) onContentChanged;
  final bool sidebarCollapsed;
  final VoidCallback onToggleSidebar;

  const TabletDocumentArea({
    super.key,
    required this.textController,
    required this.previewScrollController,
    required this.sourceScrollController,
    required this.onContentChanged,
    required this.sidebarCollapsed,
    required this.onToggleSidebar,
  });

  @override
  ConsumerState<TabletDocumentArea> createState() =>
      _TabletDocumentAreaState();
}

class _TabletDocumentAreaState extends ConsumerState<TabletDocumentArea> {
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

    final ratio = _readScrollRatio(currentController);

    ref.read(editorControllerProvider.notifier).toggleMode();

    if (ratio > 0) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || !targetController.hasClients) return;
        final max = targetController.position.maxScrollExtent;
        targetController.jumpTo((max * ratio).clamp(0.0, max));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final editorState = ref.watch(editorControllerProvider);

    return Stack(
      children: [
        // ── Document content ──
        // Fills the full width so vertical-scroll gestures work anywhere.
        // Horizontal insets inside each editor keep text comfortably readable.
        LayoutBuilder(
          builder: (context, constraints) {
            final sideInset =
                ((constraints.maxWidth - ResponsiveBreakpoints.tabletMaxContentWidth) / 2)
                    .clamp(0.0, double.infinity);
            return editorState.mode == EditorMode.source
                ? MarkdownSourceEditor(
                    controller: widget.textController,
                    onChanged: widget.onContentChanged,
                    fontSize: editorState.fontSize,
                    monospace: editorState.monospaceEnabled,
                    scrollController: widget.sourceScrollController,
                    // TextField contentPadding isn't scrollable like
                    // ListView padding, so keep sideInset small to avoid
                    // wide dead zones while still giving a bit of margin.
                    sideInset: (sideInset / 4).clamp(0.0, 48.0),
                  )
                : RepaintBoundary(
                    child: MarkdownPreview(
                      content: editorState.content,
                      fontSize: editorState.fontSize,
                      scrollController: widget.previewScrollController,
                      sideInset: sideInset,
                    ),
                  );
          },
        ),

        // ── Floating top bar — always visible on tablet ──
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: SafeArea(
            bottom: false,
            child: EditorTopBar(
              fileName: editorState.displayName,
              onToggleMode: _switchModePreserveScroll,
              onMenuTap: widget.sidebarCollapsed
                  ? widget.onToggleSidebar
                  : null,
            ),
          ),
        ),
      ],
    );
  }
}
