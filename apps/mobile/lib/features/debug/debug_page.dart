import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart' as p;
import '../../theme/theme_tokens.dart';
import '../../core/constants/ui_performance_config.dart';
import '../../core/responsive/responsive_breakpoints.dart';
import '../../core/responsive/responsive_layout.dart';
import '../../data/db/app_database.dart';
import '../../data/local/secure_storage_service.dart';
import '../../features/editor/editor_controller.dart';
import '../../features/sync/sync_controller.dart';

class DebugPage extends ConsumerStatefulWidget {
  const DebugPage({super.key});

  @override
  ConsumerState<DebugPage> createState() => _DebugPageState();
}

class _DebugPageState extends ConsumerState<DebugPage> {
  Map<String, dynamic> _dbInfo = {};
  List<Map<String, dynamic>> _settingsRows = [];
  Map<String, dynamic> _syncRow = {};
  bool _loading = true;

  // Git diagnostics
  bool _hasGitToken = false;
  bool _workspaceExists = false;
  bool _workspaceIsEmpty = true;
  bool _isGitRepo = false;
  bool _gitConfigExists = false;
  String _remoteOriginUrl = '';
  bool _remoteMatchesSettings = false;

  @override
  void initState() {
    super.initState();
    _loadDebugInfo();
  }

  Future<void> _loadDebugInfo() async {
    final db = await AppDatabase.database;
    final path = await getDatabasesPath();
    final dbPath = p.join(path, 'doc_mobile.sqlite');
    final dbFile = File(dbPath);
    final exists = await dbFile.exists();
    final size = exists ? await dbFile.length() : 0;

    final tables = ['settings', 'file_index', 'recent_files', 'sync_state', 'trash_entries'];
    final counts = <String, int>{};
    for (final t in tables) {
      counts[t] = Sqflite.firstIntValue(await db.rawQuery('SELECT COUNT(*) FROM $t')) ?? 0;
    }

    final settingsRows = await db.query('settings');
    final syncRows = await db.query('sync_state');
    final syncRow = syncRows.isNotEmpty ? Map<String, dynamic>.from(syncRows.first) : <String, dynamic>{};

    final appDir = await getApplicationDocumentsDirectory();
    final workspacePath = '${appDir.path}/doc/workspace';
    final manifestPath = '${appDir.path}/doc/trash/manifest.json';
    final manifestMigratedPath = '$manifestPath.migrated';
    final manifestExists = await File(manifestPath).exists();
    final manifestMigratedExists = await File(manifestMigratedPath).exists();

    final spMigration = settingsRows.any((r) => r['key'] == 'migration.shared_prefs.v1' && r['value'] == 'done');
    final trashMigration = settingsRows.any((r) => r['key'] == 'migration.trash_manifest.v1' && r['value'] == 'done');

    // Git diagnostics
    final secureStorage = SecureStorageService();
    final hasToken = await secureStorage.hasGitToken();

    final wsDir = Directory(workspacePath);
    final wsExists = await wsDir.exists();
    final wsIsEmpty = !wsExists || (await wsDir.list().toList()).isEmpty;

    final gitDir = Directory(p.join(workspacePath, '.git'));
    final isGitRepo = await gitDir.exists();
    final gitConfigPath = p.join(workspacePath, '.git', 'config');
    final gitConfigExists = await File(gitConfigPath).exists();

    String remoteOrigin = '';
    bool remoteMatches = false;
    if (gitConfigExists) {
      try {
        final configContent = await File(gitConfigPath).readAsString();
        final urlMatch = RegExp(r'url\s*=\s*(.+)').firstMatch(configContent);
        remoteOrigin = urlMatch?.group(1)?.trim() ?? '';
      } catch (_) {}
    }
    final settingsRemoteUrl = settingsRows.firstWhere((r) => r['key'] == 'git_remote_url', orElse: () => {'value': ''})['value'] as String? ?? '';
    remoteMatches = remoteOrigin.isNotEmpty && remoteOrigin == settingsRemoteUrl;

    setState(() {
      _dbInfo = {
        'dbPath': dbPath,
        'exists': exists,
        'size': size,
        'counts': counts,
        'appDir': appDir.path,
        'workspacePath': workspacePath,
        'trashPath': '${appDir.path}/doc/trash',
        'sharedPrefsMigration': spMigration ? 'done' : 'pending',
        'trashManifestMigration': trashMigration ? 'done' : 'pending',
        'manifestExists': manifestExists,
        'manifestMigratedExists': manifestMigratedExists,
      };
      _settingsRows = settingsRows;
      _syncRow = syncRow;
      _hasGitToken = hasToken;
      _workspaceExists = wsExists;
      _workspaceIsEmpty = wsIsEmpty;
      _isGitRepo = isGitRepo;
      _gitConfigExists = gitConfigExists;
      _remoteOriginUrl = remoteOrigin;
      _remoteMatchesSettings = remoteMatches;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    final editorState = ref.watch(editorControllerProvider);
    final syncState = ref.watch(syncControllerProvider);

    if (_loading) {
      return Scaffold(
        backgroundColor: tokens.pageBg,
        body: Center(child: CircularProgressIndicator(color: tokens.accent)),
      );
    }

    final counts = _dbInfo['counts'] as Map<String, dynamic>;

    return Scaffold(
      backgroundColor: tokens.pageBg,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(
                children: [
                  GestureDetector(
                    onTap: () => context.pop(),
                    child: Icon(Icons.arrow_back_ios_rounded, color: tokens.textPrimary, size: 20),
                  ),
                  const Spacer(),
                  Text('开发者调试', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
                  const Spacer(),
                  const SizedBox(width: 20),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                children: [
                  RepaintBoundary(child: _SectionCard(title: '路径信息', tokens: tokens, children: [
                    _KVRow(label: 'App 数据', value: _dbInfo['appDir'], tokens: tokens),
                    _KVRow(label: 'Workspace', value: _dbInfo['workspacePath'], tokens: tokens),
                    _KVRow(label: 'Trash', value: _dbInfo['trashPath'], tokens: tokens),
                    _KVRow(label: 'SQLite', value: _dbInfo['dbPath'], tokens: tokens),
                    _KVRow(label: 'DB 大小', value: '${(_dbInfo['size'] as int) ~/ 1024} KB', tokens: tokens),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: 'SQLite 表行数', tokens: tokens, children: [
                    for (final entry in (counts).entries)
                      _KVRow(label: entry.key, value: '${entry.value}', tokens: tokens),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: '迁移状态', tokens: tokens, children: [
                    _KVRow(label: 'SharedPreferences', value: _dbInfo['sharedPrefsMigration'] ?? 'pending', tokens: tokens),
                    _KVRow(label: 'Trash Manifest', value: _dbInfo['trashManifestMigration'] ?? 'pending', tokens: tokens),
                    _KVRow(label: 'manifest.json', value: '${_dbInfo['manifestExists']}', tokens: tokens),
                    _KVRow(label: 'manifest.migrated', value: '${_dbInfo['manifestMigratedExists']}', tokens: tokens),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: 'Settings', tokens: tokens, children: [
                    for (final row in _settingsRows)
                      _KVRow(label: row['key'] as String, value: row['value'] as String, tokens: tokens),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: '编辑器状态', tokens: tokens, children: [
                    _KVRow(label: '当前文件', value: editorState.relativePath ?? '未命名', tokens: tokens),
                    _KVRow(label: 'Dirty', value: '${editorState.isDirty}', tokens: tokens),
                    _KVRow(label: 'Mode', value: editorState.mode.name, tokens: tokens),
                    _KVRow(label: '字号', value: '${editorState.fontSize.round()}', tokens: tokens),
                    _KVRow(label: '字数', value: '${editorState.stats.words}', tokens: tokens),
                    _KVRow(label: '字符数', value: '${editorState.stats.characters}', tokens: tokens),
                    _KVRow(label: '行数', value: '${editorState.stats.lines}', tokens: tokens),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: 'Git 配置', tokens: tokens, children: [
                    _KVRow(label: 'hasGitToken', value: '$_hasGitToken', tokens: tokens),
                    _KVRow(label: 'Settings Remote', value: _settingsRows.firstWhere((r) => r['key'] == 'git_remote_url', orElse: () => {'value': '未设置'})['value'] as String? ?? '未设置', tokens: tokens),
                    _KVRow(label: 'Workspace 存在', value: '$_workspaceExists', tokens: tokens),
                    _KVRow(label: 'Workspace 为空', value: '$_workspaceIsEmpty', tokens: tokens),
                    _KVRow(label: 'isGitRepo (.git)', value: '$_isGitRepo', tokens: tokens),
                    _KVRow(label: '.git/config 存在', value: '$_gitConfigExists', tokens: tokens),
                    _KVRow(label: 'Origin Remote', value: _remoteOriginUrl.isEmpty ? '-（无）' : _remoteOriginUrl, tokens: tokens),
                    _KVRow(label: 'Remote 匹配', value: _remoteOriginUrl.isEmpty ? '-（N/A）' : '$_remoteMatchesSettings', tokens: tokens),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: 'Sync State (内存)', tokens: tokens, children: [
                    _KVRow(label: '状态', value: syncState.syncInfo.status.name, tokens: tokens),
                    _KVRow(label: 'Remote', value: syncState.syncInfo.remoteUrl ?? '未配置', tokens: tokens),
                    _KVRow(label: 'Branch', value: syncState.syncInfo.branch ?? '-', tokens: tokens),
                    _KVRow(label: 'HEAD', value: syncState.syncInfo.lastCommitHash ?? '-', tokens: tokens),
                    _KVRow(label: 'Last Sync', value: syncState.syncInfo.lastSyncAt?.toString() ?? '-', tokens: tokens),
                    _KVRow(label: 'Error', value: syncState.syncInfo.errorMessage ?? '-（无）', tokens: tokens),
                    _KVRow(label: 'Busy', value: '${syncState.isBusy}', tokens: tokens),
                    const SizedBox(height: 8),
                    Row(children: [
                      _DebugButton(label: '刷新状态', tokens: tokens, onTap: () async {
                        await ref.read(syncControllerProvider.notifier).refreshStatus();
                        await _loadDebugInfo();
                      }),
                      const SizedBox(width: 8),
                      _DebugButton(label: '同步', tokens: tokens, onTap: () async {
                        await ref.read(syncControllerProvider.notifier).syncNow();
                        ref.invalidate(fileListProvider);
                        ref.invalidate(trashListProvider);
                        await _loadDebugInfo();
                      }),
                    ]),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: 'Sync State (SQLite)', tokens: tokens, children: [
                    if (_syncRow.isEmpty)
                      _KVRow(label: 'sync_state', value: '（空表）', tokens: tokens)
                    else ...[
                      _KVRow(label: 'status', value: _syncRow['status']?.toString() ?? '-', tokens: tokens),
                      _KVRow(label: 'remote_url', value: _syncRow['remote_url']?.toString() ?? '-', tokens: tokens),
                      _KVRow(label: 'branch', value: _syncRow['branch']?.toString() ?? '-', tokens: tokens),
                      _KVRow(label: 'last_commit_hash', value: _syncRow['last_commit_hash']?.toString() ?? '-', tokens: tokens),
                      _KVRow(label: 'last_sync_at', value: _syncRow['last_sync_at']?.toString() ?? '-', tokens: tokens),
                      _KVRow(label: 'error_message', value: _syncRow['error_message']?.toString() ?? '-（无）', tokens: tokens),
                    ],
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: '数据操作', tokens: tokens, children: [
                    _DebugButton(label: '重新扫描', tokens: tokens, onTap: () {
                      ref.invalidate(fileListProvider);
                      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('已刷新')));
                    }),
                    const SizedBox(height: 6),
                    _DebugButton(label: '清理过期回收站', tokens: tokens, onTap: () async {
                      final result = await ref.read(fileRepoProvider).cleanupExpiredTrash();
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(content: Text('已清理 ${result.deletedCount} 项${result.failedCount > 0 ? "，${result.failedCount} 项失败" : ""}')),
                        );
                      }
                    }),
                    const SizedBox(height: 6),
                    _DebugButton(label: '复制 Debug JSON', tokens: tokens, onTap: () => _copyDebugJson()),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _SectionCard(title: '性能', tokens: tokens, children: [
                    _KVRow(label: 'enableHeavyBlur', value: '${UiPerformanceConfig.enableHeavyBlur}', tokens: tokens),
                    _KVRow(label: 'lightBlurSigma', value: '${UiPerformanceConfig.lightBlurSigma}', tokens: tokens),
                    _KVRow(label: '文件数量', value: '${counts['file_index']}', tokens: tokens),
                    _KVRow(label: '回收站', value: '${counts['trash_entries']}', tokens: tokens),
                  ])),
                  const SizedBox(height: 16),
                  RepaintBoundary(child: _LayoutDiagnosticsSection(tokens: tokens)),
                  const SizedBox(height: 48),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _copyDebugJson() {
    final editorState = ref.read(editorControllerProvider);
    final syncState = ref.read(syncControllerProvider);
    final counts = _dbInfo['counts'] as Map<String, dynamic>;
    final json = {
      'app': {'name': 'Doc. Mobile', 'version': '1.0.0'},
      'paths': {
        'appDir': _dbInfo['appDir'],
        'workspace': _dbInfo['workspacePath'],
        'trash': _dbInfo['trashPath'],
        'sqlite': _dbInfo['dbPath'],
      },
      'database': {'size': _dbInfo['size'], 'counts': counts},
      'settings': {for (final r in _settingsRows) r['key']: r['value']},
      'editor': {
        'file': editorState.relativePath,
        'dirty': editorState.isDirty,
        'mode': editorState.mode.name,
      },
      'sync': {
        'status': syncState.syncInfo.status.name,
        'remote': syncState.syncInfo.remoteUrl,
      },
    };
    Clipboard.setData(ClipboardData(text: jsonEncode(json)));
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Debug JSON 已复制')));
  }
}

class _SectionCard extends StatelessWidget {
  final String title;
  final DocThemeTokens tokens;
  final List<Widget> children;
  const _SectionCard({required this.title, required this.tokens, required this.children});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: tokens.surfaceElevated,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: tokens.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: tokens.accent)),
          const SizedBox(height: 12),
          ...children,
        ],
      ),
    );
  }
}

class _KVRow extends StatelessWidget {
  final String label;
  final String value;
  final DocThemeTokens tokens;
  const _KVRow({required this.label, required this.value, required this.tokens});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(label, style: TextStyle(fontSize: 13, color: tokens.textMuted)),
          ),
          Expanded(
            child: SelectableText(value, style: TextStyle(fontSize: 13, color: tokens.textPrimary)),
          ),
        ],
      ),
    );
  }
}

class _LayoutDiagnosticsSection extends StatelessWidget {
  final DocThemeTokens tokens;
  const _LayoutDiagnosticsSection({required this.tokens});

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final orientation =
        size.width > size.height ? 'landscape' : 'portrait';
    final useTablet = ResponsiveLayout.shouldUseTabletLayout(
      width: size.width,
      height: size.height,
    );

    return _SectionCard(
      title: '布局诊断 (Layout Diagnostics)',
      tokens: tokens,
      children: [
        _KVRow(
          label: 'width',
          value: '${size.width.toStringAsFixed(1)} dp',
          tokens: tokens,
        ),
        _KVRow(
          label: 'height',
          value: '${size.height.toStringAsFixed(1)} dp',
          tokens: tokens,
        ),
        _KVRow(label: 'orientation', value: orientation, tokens: tokens),
        _KVRow(
          label: 'useTabletLayout',
          value: '$useTablet',
          tokens: tokens,
        ),
        _KVRow(
          label: 'breakpoint',
          value: '${ResponsiveBreakpoints.tabletMinWidth} dp',
          tokens: tokens,
        ),
        _KVRow(
          label: 'maxContentWidth',
          value: '${ResponsiveBreakpoints.tabletMaxContentWidth} dp',
          tokens: tokens,
        ),
        _KVRow(
          label: 'expandedSidebar',
          value: '${ResponsiveBreakpoints.tabletSidebarExpandedWidth} dp',
          tokens: tokens,
        ),
        _KVRow(
          label: 'collapsedSidebar',
          value: '${ResponsiveBreakpoints.tabletSidebarCollapsedWidth} dp',
          tokens: tokens,
        ),
        const SizedBox(height: 8),
        Text(
          '提示：sidebarCollapsed / activeSidebarTab 保存在 EditorPage 内存中，横竖屏切换时保留。平板模式下展开 App 查看。',
          style: TextStyle(fontSize: 11, color: tokens.textMuted),
        ),
      ],
    );
  }
}

class _DebugButton extends StatelessWidget {
  final String label;
  final DocThemeTokens tokens;
  final VoidCallback? onTap;
  const _DebugButton({required this.label, required this.tokens, this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: tokens.hoverBg,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: tokens.border),
        ),
        child: Text(label, style: TextStyle(fontSize: 13, color: tokens.textSecondary)),
      ),
    );
  }
}
