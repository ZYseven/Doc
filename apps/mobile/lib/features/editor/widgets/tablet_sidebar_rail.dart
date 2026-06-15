import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../domain/repositories/git_repository_service.dart';
import '../../../theme/theme_tokens.dart';
import '../../sync/sync_controller.dart';
import '../editor_controller.dart';

/// Which tab is active in the tablet sidebar.
enum TabletSidebarTab { files, outline }

/// Collapsed icon rail (72 dp) shown when the tablet sidebar is hidden.
///
/// Tapping an icon either expands the sidebar (and switches to the
/// corresponding tab) or triggers the associated action directly.
class TabletSidebarRail extends ConsumerWidget {
  final VoidCallback onExpand;
  final void Function(TabletSidebarTab tab)? onNavigateToTab;

  /// Dedicated callback for the search icon — the parent should expand the
  /// sidebar AND focus the search field.
  final VoidCallback? onSearchTap;

  const TabletSidebarRail({
    super.key,
    required this.onExpand,
    this.onNavigateToTab,
    this.onSearchTap,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final syncState = ref.watch(syncControllerProvider);

    return Container(
      width: 72,
      decoration: BoxDecoration(
        color: tokens.pageBg,
        border: Border(right: BorderSide(color: tokens.border, width: 0.5)),
      ),
      child: SafeArea(
        child: Column(
          children: [
            const SizedBox(height: 8),
            // ── Expand button ──
            _RailIcon(
              icon: Icons.menu_open_rounded,
              tooltip: '展开侧栏',
              onTap: onExpand,
              tokens: tokens,
            ),
            const Spacer(),
            // ── Middle: navigation icons ──
            _RailIcon(
              icon: Icons.folder_rounded,
              tooltip: '文件',
              onTap: () => onNavigateToTab?.call(TabletSidebarTab.files),
              tokens: tokens,
            ),
            const SizedBox(height: 8),
            _RailIcon(
              icon: Icons.list_alt_rounded,
              tooltip: '大纲',
              onTap: () => onNavigateToTab?.call(TabletSidebarTab.outline),
              tokens: tokens,
            ),
            const SizedBox(height: 8),
            _RailIcon(
              icon: Icons.search_rounded,
              tooltip: '搜索',
              onTap: () {
                if (onSearchTap != null) {
                  onSearchTap!();
                } else {
                  onNavigateToTab?.call(TabletSidebarTab.files);
                }
              },
              tokens: tokens,
            ),
            const SizedBox(height: 8),
            _RailIcon(
              icon: Icons.sync_rounded,
              tooltip: '同步',
              onTap: () async {
                final controller = ref.read(syncControllerProvider.notifier);
                await controller.refreshStatus();
                final info = ref.read(syncControllerProvider).syncInfo;
                if (info.status == SyncStatus.notConfigured) {
                  if (!context.mounted) return;
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('请先在设置中配置远程地址')),
                  );
                  return;
                }
                await controller.syncNow();
                ref.invalidate(fileListProvider);
                ref.invalidate(trashListProvider);
              },
              isActive: syncState.isBusy,
              tokens: tokens,
            ),
            const SizedBox(height: 8),
            _RailIcon(
              icon: Icons.delete_outline_rounded,
              tooltip: '回收站',
              onTap: () => context.push('/trash'),
              tokens: tokens,
            ),
            const SizedBox(height: 8),
            _RailIcon(
              icon: Icons.settings_outlined,
              tooltip: '设置',
              onTap: () => context.push('/settings'),
              tokens: tokens,
            ),
            const Spacer(),
          ],
        ),
      ),
    );
  }
}

/// A single icon button in the collapsed rail.  Minimum 48×48 touch target.
class _RailIcon extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback? onTap;
  final bool isActive;
  final DocThemeTokens tokens;

  const _RailIcon({
    required this.icon,
    required this.tooltip,
    this.onTap,
    this.isActive = false,
    required this.tokens,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          width: 48,
          height: 48,
          margin: const EdgeInsets.symmetric(vertical: 2),
          decoration: BoxDecoration(
            color: isActive ? tokens.accentSoft : Colors.transparent,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Icon(
            icon,
            size: 24,
            color: isActive ? tokens.accent : tokens.textSecondary,
          ),
        ),
      ),
    );
  }
}
