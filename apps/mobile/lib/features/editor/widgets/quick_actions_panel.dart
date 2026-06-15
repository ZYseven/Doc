import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../theme/theme_tokens.dart';
import '../../sync/sync_controller.dart';

/// A single quick-action tile with hover animation.
class QuickActionTile extends StatefulWidget {
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final Color? iconColor;
  final Color? labelColor;
  final bool spinning;

  const QuickActionTile({
    super.key,
    required this.icon,
    required this.label,
    this.onTap,
    this.iconColor,
    this.labelColor,
    this.spinning = false,
  });

  @override
  State<QuickActionTile> createState() => _QuickActionTileState();
}

class _QuickActionTileState extends State<QuickActionTile>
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
  void didUpdateWidget(QuickActionTile oldWidget) {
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
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final iconWidget = widget.spinning
        ? RotationTransition(
            turns: _spinController,
            child: Icon(widget.icon,
                color: widget.iconColor ?? tokens.textSecondary, size: 22),
          )
        : Icon(widget.icon,
            color: widget.iconColor ?? tokens.textSecondary, size: 22);

    return GestureDetector(
      onTap: widget.onTap,
      onTapDown: (_) => setState(() => _isHovered = true),
      onTapUp: (_) => setState(() => _isHovered = false),
      onTapCancel: () => setState(() => _isHovered = false),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 120),
        height: 52,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        decoration: BoxDecoration(
          color: _isHovered ? tokens.hoverBg : Colors.transparent,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          children: [
            iconWidget,
            const SizedBox(width: 14),
            Text(
              widget.label,
              style: TextStyle(
                fontSize: 17,
                color: widget.labelColor ?? tokens.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Reusable quick-actions panel.
///
/// Shows the five primary actions (new file, new folder, sync, trash, settings)
/// as a vertical column.  Each action is driven by a [VoidCallback] so the
/// parent controls the behaviour.
class QuickActionsPanel extends ConsumerWidget {
  final VoidCallback? onNewFile;
  final VoidCallback? onNewFolder;
  final VoidCallback? onSync;
  final VoidCallback? onTrash;
  final VoidCallback? onSettings;

  const QuickActionsPanel({
    super.key,
    this.onNewFile,
    this.onNewFolder,
    this.onSync,
    this.onTrash,
    this.onSettings,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final syncState = ref.watch(syncControllerProvider);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
      child: Column(
        children: [
          QuickActionTile(
            icon: Icons.add_rounded,
            label: '新建文件',
            onTap: onNewFile,
          ),
          QuickActionTile(
            icon: Icons.create_new_folder_rounded,
            label: '新建文件夹',
            onTap: onNewFolder,
          ),
          QuickActionTile(
            icon: Icons.sync_rounded,
            label: '同步',
            onTap: onSync,
            spinning: syncState.isBusy,
          ),
          QuickActionTile(
            icon: Icons.delete_outline_rounded,
            label: '回收站',
            onTap: onTrash,
          ),
          QuickActionTile(
            icon: Icons.settings_outlined,
            label: '设置',
            onTap: onSettings,
          ),
        ],
      ),
    );
  }
}
