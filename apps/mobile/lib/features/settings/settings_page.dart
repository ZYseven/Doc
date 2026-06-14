import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../theme/theme_tokens.dart';
import '../../theme/theme_controller.dart';
import '../../theme/app_colors.dart';
import '../../core/widgets/doc_input_sheet.dart';
import '../../data/providers.dart';
import '../editor/editor_controller.dart';
import '../sync/sync_controller.dart';
import '../../domain/repositories/git_repository_service.dart';

class SettingsPage extends ConsumerStatefulWidget {
  const SettingsPage({super.key});

  @override
  ConsumerState<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends ConsumerState<SettingsPage> {
  int _versionTapCount = 0;
  bool _debugMode = false;
  String _remoteUrl = '';
  bool _hasGitToken = false;

  @override
  void initState() {
    super.initState();
    _loadDebugMode();
    _loadSyncSettings();
  }

  Future<void> _loadDebugMode() async {
    final settings = await ref.read(settingsRepositoryProvider).loadSettings();
    if (!mounted) return;
    setState(() => _debugMode = settings.debugModeEnabled);
  }

  Future<void> _loadSyncSettings() async {
    final settings = await ref.read(settingsRepositoryProvider).loadSettings();
    if (!mounted) return;
    setState(() {
      _remoteUrl = settings.gitRemoteUrl ?? '';
      _hasGitToken = settings.hasGitToken;
    });
  }

  Future<void> _toggleDebugMode() async {
    setState(() => _debugMode = !_debugMode);
    await ref.read(settingsRepositoryProvider).setDebugModeEnabled(_debugMode);
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_debugMode ? '开发者模式已开启' : '开发者模式已关闭')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final themeState = ref.watch(themeControllerProvider);
    final editorState = ref.watch(editorControllerProvider);

    return Scaffold(
      backgroundColor: tokens.pageBg,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(
                children: [
                  const Spacer(),
                  Text('设置', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
                  const Spacer(),
                  GestureDetector(
                    onTap: () => context.pop(),
                    child: Container(width: 32, height: 32, decoration: BoxDecoration(color: tokens.glass, shape: BoxShape.circle, border: Border.all(color: tokens.border)),
                      child: Icon(Icons.close_rounded, color: tokens.textSecondary, size: 18)),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                children: [
                  _SettingsGroup(title: null, tokens: tokens, items: [
                    _SettingsItem(icon: Icons.info_outline_rounded, label: '关于', subtitle: '版本 1.0.0', tokens: tokens,
                      onTap: () {
                        _versionTapCount++;
                        if (_versionTapCount >= 5) {
                          _versionTapCount = 0;
                          _toggleDebugMode();
                        }
                        _showAbout(context, tokens);
                      }),
                  ]),
                  const SizedBox(height: 24),
                  _SettingsGroup(title: '编辑器', tokens: tokens, items: [
                    _SettingsItem(icon: Icons.text_fields_rounded, label: '字号', subtitle: '${editorState.fontSize.round()}', tokens: tokens,
                      onTap: () => _showFontSizeSheet(context, ref, tokens)),
                    _SettingsItem(icon: Icons.code_rounded, label: '等宽字体', subtitle: editorState.monospaceEnabled ? '开启' : '关闭', tokens: tokens,
                      onTap: () => _toggleMonospace(ref)),
                  ]),
                  const SizedBox(height: 24),
                  _SettingsGroup(title: '文件与同步', tokens: tokens, items: [
                    _SettingsItem(icon: Icons.sync_rounded, label: '同步状态', subtitle: _syncSubtitle(), tokens: tokens,
                      onTap: () => _showSyncStatus(context, tokens)),
                    _SettingsItem(icon: Icons.cloud_queue_rounded, label: '远程地址', subtitle: _remoteUrl.isEmpty ? '未配置' : _remoteUrl, tokens: tokens,
                      onTap: () => _showRemoteUrlSheet(context, ref, tokens)),
                    _SettingsItem(icon: Icons.security_rounded, label: 'Git Token', subtitle: _hasGitToken ? '已配置' : '未配置', tokens: tokens,
                      onTap: () => _showGitTokenSheet(context, ref, tokens)),
                  ]),
                  const SizedBox(height: 24),
                  _SettingsGroup(title: '外观', tokens: tokens, items: [
                    _SettingsItem(icon: Icons.palette_outlined, label: '主题与颜色',
                      subtitle: '${_modeName(themeState.mode)} · ${_colorName(themeState.accentColor)}', tokens: tokens,
                      onTap: () => context.push('/settings/appearance')),
                  ]),
                  const SizedBox(height: 24),
                  _SettingsGroup(title: '数据', tokens: tokens, items: [
                    _SettingsItem(icon: Icons.delete_outline_rounded, label: '回收站', subtitle: '', tokens: tokens,
                      onTap: () => context.push('/trash')),
                    _SettingsItem(icon: Icons.storage_rounded, label: '数据管理', subtitle: '', tokens: tokens,
                      onTap: () => _showDataManagement(context, ref, tokens)),
                  ]),
                  if (_debugMode) ...[
                    const SizedBox(height: 24),
                    _SettingsGroup(title: '开发者', tokens: tokens, items: [
                      _SettingsItem(icon: Icons.bug_report_outlined, label: '开发者调试', subtitle: '', tokens: tokens,
                        onTap: () => context.push('/debug')),
                      _SettingsItem(icon: Icons.close_fullscreen_rounded, label: '关闭开发者模式', subtitle: '', tokens: tokens,
                        onTap: () => _toggleDebugMode()),
                    ]),
                  ],
                  const SizedBox(height: 48),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _modeName(AppThemeMode mode) {
    switch (mode) {
      case AppThemeMode.system: return '跟随系统';
      case AppThemeMode.light: return '浅色';
      case AppThemeMode.dark: return '深色';
    }
  }

  String _colorName(Color c) {
    if (c.toARGB32() == AppColors.blue.toARGB32()) return '蓝色';
    if (c.toARGB32() == AppColors.green.toARGB32()) return '绿色';
    if (c.toARGB32() == AppColors.orange.toARGB32()) return '橙色';
    if (c.toARGB32() == AppColors.pink.toARGB32()) return '粉色';
    if (c.toARGB32() == AppColors.cyan.toARGB32()) return '青色';
    return '紫色';
  }

  void _showAbout(BuildContext context, DocThemeTokens tokens) {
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
            borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
            border: Border.all(color: tokens.border),
          ),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
            const SizedBox(height: 20),
            Text('Doc.', style: TextStyle(fontSize: 32, fontWeight: FontWeight.w700, color: tokens.textPrimary)),
            const SizedBox(height: 8),
            Text('轻量 Markdown 写作与同步', style: TextStyle(fontSize: 14, color: tokens.textMuted)),
            const SizedBox(height: 16),
            _InfoRow(label: '版本', value: '1.0.0', tokens: tokens),
            _InfoRow(label: '平台', value: 'Android', tokens: tokens),
            if (_debugMode) _InfoRow(label: '开发者模式', value: '已开启', tokens: tokens),
            const SizedBox(height: 16),
          ]),
        ),
      ),
    );
  }

  void _showFontSizeSheet(BuildContext context, WidgetRef ref, DocThemeTokens tokens) {
    var current = ref.read(editorControllerProvider).fontSize;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      isDismissible: true,
      enableDrag: true,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.black.withValues(alpha: 0.35),
      builder: (ctx) {
        final bottomInset = MediaQuery.viewInsetsOf(ctx).bottom;
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SafeArea(
              top: false,
              child: RepaintBoundary(
                child: StatefulBuilder(
                  builder: (ctx, setSheetState) => Container(
                    padding: const EdgeInsets.fromLTRB(24, 12, 24, 32),
                    decoration: BoxDecoration(
                      color: tokens.surfaceElevated,
                      borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
                      border: Border.all(color: tokens.border),
                    ),
                    child: SingleChildScrollView(
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
                        const SizedBox(height: 20),
                        Text('字号', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
                        const SizedBox(height: 16),
                        Text('${current.round()}', style: TextStyle(fontSize: 24, color: tokens.accent)),
                        Slider(
                          value: current, min: 14, max: 24, divisions: 10,
                          activeColor: tokens.accent,
                          onChanged: (v) {
                            current = v;
                            setSheetState(() {});
                            ref.read(editorControllerProvider.notifier).setFontSize(v);
                          },
                        ),
                      ]),
                    ),
                  ),
                ),
              ),
            ),
            SizedBox(height: bottomInset),
          ],
        );
      },
    );
  }

  void _toggleMonospace(WidgetRef ref) {
    final current = ref.read(editorControllerProvider).monospaceEnabled;
    ref.read(editorControllerProvider.notifier).setMonospace(!current);
  }

  void _showSyncStatus(BuildContext context, DocThemeTokens tokens) {
    final syncState = ref.read(syncControllerProvider).syncInfo;
    final hasRemote = syncState.remoteUrl != null && syncState.remoteUrl!.isNotEmpty;
    final statusText = _syncStatusText(syncState.status);
    final backendText = 'JGit（Android 原生）';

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
            borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
            border: Border.all(color: tokens.border),
          ),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Center(child: Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2)))),
            const SizedBox(height: 20),
            Text('同步状态', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
            const SizedBox(height: 16),
            _InfoRow(label: '后端', value: backendText, tokens: tokens),
            _InfoRow(label: '远程地址', value: hasRemote ? '已配置' : '未配置', tokens: tokens),
            _InfoRow(label: 'Token', value: _hasGitToken ? '已安全存储' : '未配置', tokens: tokens),
            _InfoRow(label: '状态', value: statusText, tokens: tokens),
            if (syncState.branch != null) _InfoRow(label: '当前分支', value: syncState.branch!, tokens: tokens),
            if (syncState.lastCommitHash != null) _InfoRow(label: 'HEAD', value: syncState.lastCommitHash!, tokens: tokens),
            if (syncState.lastSyncAt != null) _InfoRow(label: '最后同步', value: _formatSyncTime(syncState.lastSyncAt!), tokens: tokens),
            if (syncState.errorMessage != null) ...[
              const SizedBox(height: 8),
              Text(syncState.errorMessage!, style: TextStyle(fontSize: 13, color: Colors.red)),
            ],
            if (syncState.status == SyncStatus.conflict) ...[
              const SizedBox(height: 8),
              Text('移动端暂不支持冲突解决，请在桌面端解决后重新同步。', style: TextStyle(fontSize: 13, color: Colors.orange)),
            ],
            const SizedBox(height: 16),
          ]),
        ),
      ),
    );
  }

  String _syncSubtitle() {
    final info = ref.read(syncControllerProvider).syncInfo;
    final hasRemote = info.remoteUrl != null && info.remoteUrl!.isNotEmpty;
    if (!hasRemote) return '未配置';
    switch (info.status) {
      case SyncStatus.notInitialized: return '已配置 · 未初始化';
      case SyncStatus.synced: return '已同步 · ${info.branch ?? "main"}';
      case SyncStatus.localModified: return '有本地修改';
      case SyncStatus.conflict: return '有冲突';
      case SyncStatus.error: return '同步失败';
      default: return info.status.name;
    }
  }

  String _syncStatusText(SyncStatus s) {
    switch (s) {
      case SyncStatus.notConfigured: return '未配置';
      case SyncStatus.notInitialized: return '未初始化';
      case SyncStatus.idle: return '空闲';
      case SyncStatus.checking: return '检查中';
      case SyncStatus.syncing: return '同步中';
      case SyncStatus.synced: return '已同步';
      case SyncStatus.localModified: return '有本地修改';
      case SyncStatus.remoteChanged: return '远端有更新';
      case SyncStatus.conflict: return '冲突';
      case SyncStatus.error: return '错误';
    }
  }

  String _formatSyncTime(DateTime t) {
    return '${t.year}-${t.month.toString().padLeft(2, '0')}-${t.day.toString().padLeft(2, '0')} ${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
  }

  void _showRemoteUrlSheet(BuildContext context, WidgetRef ref, DocThemeTokens tokens) async {
    final url = await ref.read(settingsRepositoryProvider).getGitRemoteUrl() ?? '';
    if (!context.mounted) return;
    showDocInputSheet(
      context: context,
      title: '远程地址',
      confirmText: '保存',
      initialText: url,
      builder: (ctx, controller) => buildInputField(
        controller: controller, tokens: tokens,
        hintText: 'https://github.com/user/repo',
      ),
      onConfirm: (value) async {
        await ref.read(settingsRepositoryProvider).setGitRemoteUrl(value ?? '');
        await _loadSyncSettings();
        await ref.read(syncControllerProvider.notifier).refreshStatus();
      },
    );
  }

  void _showGitTokenSheet(BuildContext context, WidgetRef ref, DocThemeTokens tokens) async {
    final hasToken = await ref.read(settingsRepositoryProvider).hasGitToken;
    if (!context.mounted) return;
    showDocInputSheet(
      context: context,
      title: 'Git Token',
      confirmText: '保存',
      builder: (ctx, controller) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(hasToken ? '已配置' : '未配置', style: TextStyle(fontSize: 14, color: tokens.textMuted)),
          const SizedBox(height: 12),
          buildInputField(controller: controller, tokens: tokens, hintText: '输入 Git Token'),
        ],
      ),
      onConfirm: (value) async {
        if (value != null && value.isNotEmpty) {
          await ref.read(settingsRepositoryProvider).saveGitToken(value);
        }
        await _loadSyncSettings();
        await ref.read(syncControllerProvider.notifier).refreshStatus();
      },
    );
  }

  void _showDataManagement(BuildContext context, WidgetRef ref, DocThemeTokens tokens) {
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
            borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
            border: Border.all(color: tokens.border),
          ),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
            const SizedBox(height: 20),
            Text('数据管理', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
            const SizedBox(height: 12),
            _SheetAction(icon: Icons.history_rounded, label: '清空最近文件', tokens: tokens, onTap: () {
              Navigator.pop(context);
              ref.read(settingsRepositoryProvider).clearRecentFiles();
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('已清空最近文件')));
            }),
            _SheetAction(icon: Icons.delete_sweep_rounded, label: '清空回收站', tokens: tokens, isDestructive: true, onTap: () async {
              Navigator.pop(context);
              await ref.read(fileRepoProvider).emptyTrash();
              ref.invalidate(trashListProvider);
              if (!context.mounted) return;
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('已清空回收站')));
            }),
            _SheetAction(icon: Icons.refresh_rounded, label: '重新扫描文件', tokens: tokens, onTap: () {
              Navigator.pop(context);
              ref.invalidate(fileListProvider);
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('已重新扫描')));
            }),
          ]),
        ),
      ),
    );
  }
}

class _SettingsGroup extends StatelessWidget {
  final String? title;
  final List<Widget> items;
  final DocThemeTokens tokens;
  const _SettingsGroup({this.title, required this.items, required this.tokens});
  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (title != null) ...[
          Text(title!, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: tokens.textMuted, letterSpacing: 0.5)),
          const SizedBox(height: 10),
        ],
        Container(
          decoration: BoxDecoration(color: tokens.surfaceElevated, borderRadius: BorderRadius.circular(16), border: Border.all(color: tokens.border)),
          child: Column(children: [
            for (int i = 0; i < items.length; i++) ...[items[i], if (i < items.length - 1) Divider(height: 1, color: tokens.border)],
          ]),
        ),
      ],
    );
  }
}

class _SettingsItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final String subtitle;
  final DocThemeTokens tokens;
  final VoidCallback? onTap;
  const _SettingsItem({required this.icon, required this.label, required this.subtitle, required this.tokens, this.onTap});
  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        height: 56, padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Row(children: [
          Icon(icon, color: tokens.accent, size: 22),
          const SizedBox(width: 14),
          Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: TextStyle(fontSize: 16, color: tokens.textPrimary)),
            if (subtitle.isNotEmpty) Text(subtitle, style: TextStyle(fontSize: 13, color: tokens.textMuted), overflow: TextOverflow.ellipsis, maxLines: 1),
          ])),
          Icon(Icons.chevron_right_rounded, color: tokens.textMuted, size: 18),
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
        child: Padding(padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          child: Row(children: [Icon(icon, color: isDestructive ? Colors.red : tokens.textSecondary, size: 22), const SizedBox(width: 16), Text(label, style: TextStyle(fontSize: 16, color: color))]))),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;
  final DocThemeTokens tokens;
  const _InfoRow({required this.label, required this.value, required this.tokens});
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(children: [
        SizedBox(width: 70, child: Text(label, style: TextStyle(fontSize: 14, color: tokens.textMuted))),
        Expanded(child: Text(value, style: TextStyle(fontSize: 14, color: tokens.textPrimary))),
      ]),
    );
  }
}
