import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../domain/repositories/git_repository_service.dart';
import '../../../theme/theme_tokens.dart';
import '../../sync/sync_controller.dart';

class VersionHistoryPage extends ConsumerStatefulWidget {
  final String relativePath;
  final String fileName;

  const VersionHistoryPage({super.key, required this.relativePath, required this.fileName});

  @override
  ConsumerState<VersionHistoryPage> createState() => _VersionHistoryPageState();
}

class _VersionHistoryPageState extends ConsumerState<VersionHistoryPage> {
  List<GitCommitInfo> _commits = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  Future<void> _loadHistory() async {
    final gitService = ref.read(fakeGitServiceProvider);
    setState(() { _loading = true; _error = null; });
    try {
      final commits = await gitService.getFileHistory(widget.relativePath);
      if (mounted) setState(() { _commits = commits; _loading = false; });
    } catch (e) {
      if (mounted) setState(() { _error = e.toString(); _loading = false; });
    }
  }

  Future<void> _openCommit(GitCommitInfo commit) async {
    final gitService = ref.read(fakeGitServiceProvider);
    final diffLines = await gitService.getFileDiff(widget.relativePath, commit.hash);
    if (!mounted) return;

    if (!context.mounted) return;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      isDismissible: true,
      enableDrag: true,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.black.withValues(alpha: 0.35),
      builder: (ctx) {
        final tokens = Theme.of(context).extension<DocThemeTokens>()!;
        final isDark = Theme.of(context).brightness == Brightness.dark;
        final addBg = isDark ? const Color(0x3018A058) : const Color(0x3018A058);
        final delBg = isDark ? const Color(0x40D73A49) : const Color(0x30D73A49);
        final addFg = isDark ? const Color(0xFF6BCB77) : const Color(0xFF1A7F37);
        final delFg = isDark ? const Color(0xFFFF8080) : const Color(0xFFCF222E);

        return DraggableScrollableSheet(
          initialChildSize: 0.85,
          minChildSize: 0.4,
          maxChildSize: 0.95,
          expand: false,
          builder: (ctx, scrollController) {
            return Container(
              decoration: BoxDecoration(
                color: tokens.surfaceElevated,
                borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
                border: Border.all(color: tokens.border),
              ),
              child: Column(
                children: [
                  const SizedBox(height: 8),
                  Container(width: 36, height: 4, decoration: BoxDecoration(color: tokens.textMuted, borderRadius: BorderRadius.circular(2))),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(commit.shortHash, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
                              Text(commit.message, maxLines: 2, overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 12, color: tokens.textMuted)),
                            ],
                          ),
                        ),
                        const SizedBox(width: 12),
                        GestureDetector(
                          onTap: () => Navigator.pop(ctx),
                          child: Icon(Icons.close_rounded, size: 20, color: tokens.textMuted),
                        ),
                      ],
                    ),
                  ),
                  // Diff summary
                  if (diffLines.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: Row(
                        children: [
                          _DiffBadge(label: '+${diffLines.where((l) => l.kind == 'add').length}', color: addFg),
                          const SizedBox(width: 8),
                          _DiffBadge(label: '-${diffLines.where((l) => l.kind == 'delete').length}', color: delFg),
                        ],
                      ),
                    ),
                  const SizedBox(height: 8),
                  Divider(height: 1, color: tokens.border),
                  Expanded(
                    child: diffLines.isEmpty
                        ? Center(child: Text('无变更', style: TextStyle(color: tokens.textMuted)))
                        : ListView.builder(
                            controller: scrollController,
                            itemCount: diffLines.length,
                            itemBuilder: (context, index) {
                              final l = diffLines[index];
                              final isAdd = l.kind == 'add';
                              return Container(
                                color: isAdd ? addBg : delBg,
                                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 2),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    SizedBox(
                                      width: 44,
                                      child: Text(
                                        '${isAdd ? "+" : "-"}${l.line}',
                                        style: TextStyle(fontSize: 11, fontFamily: 'monospace', color: isAdd ? addFg : delFg),
                                      ),
                                    ),
                                    Expanded(
                                      child: SelectableText(
                                        l.text,
                                        style: TextStyle(fontSize: 13, fontFamily: 'monospace', color: tokens.textPrimary, height: 1.5),
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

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
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('版本历史', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: tokens.textPrimary)),
                        Text(widget.fileName, style: TextStyle(fontSize: 13, color: tokens.textMuted), overflow: TextOverflow.ellipsis),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Divider(height: 1, color: tokens.border),
            Expanded(
              child: _loading
                  ? Center(child: CircularProgressIndicator(color: tokens.accent))
                  : _error != null
                      ? Center(child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(Icons.error_outline, size: 40, color: tokens.textMuted),
                            const SizedBox(height: 12),
                            Text(_error!, style: TextStyle(color: tokens.textMuted)),
                            const SizedBox(height: 12),
                            GestureDetector(
                              onTap: _loadHistory,
                              child: Text('重试', style: TextStyle(color: tokens.accent)),
                            ),
                          ],
                        ))
                      : _commits.isEmpty
                          ? Center(child: Text('暂无版本历史', style: TextStyle(color: tokens.textMuted)))
                          : ListView.separated(
                              padding: const EdgeInsets.symmetric(vertical: 8),
                              itemCount: _commits.length,
                              separatorBuilder: (context, index) => Divider(height: 1, indent: 16, endIndent: 16, color: tokens.border),
                              itemBuilder: (context, index) {
                                final c = _commits[index];
                                return ListTile(
                                  contentPadding: const EdgeInsets.symmetric(horizontal: 16),
                                  leading: Container(
                                    width: 40, height: 40,
                                    decoration: BoxDecoration(
                                      color: tokens.accentSoft,
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: Icon(Icons.history_rounded, size: 20, color: tokens.accent),
                                  ),
                                  title: Text(c.message, maxLines: 1, overflow: TextOverflow.ellipsis,
                                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500, color: tokens.textPrimary)),
                                  subtitle: Text('${c.shortHash} · ${_formatTime(c.timestamp)} · ${c.author}',
                                    style: TextStyle(fontSize: 12, color: tokens.textMuted)),
                                  onTap: () => _openCommit(c),
                                );
                              },
                            ),
            ),
          ],
        ),
      ),
    );
  }

  String _formatTime(DateTime t) {
    final now = DateTime.now();
    final diff = now.difference(t);
    if (diff.inMinutes < 60) return '${diff.inMinutes} 分钟前';
    if (diff.inHours < 24) return '${diff.inHours} 小时前';
    if (diff.inDays < 30) return '${diff.inDays} 天前';
    return '${t.year}-${t.month.toString().padLeft(2, '0')}-${t.day.toString().padLeft(2, '0')}';
  }
}

class _DiffBadge extends StatelessWidget {
  final String label;
  final Color color;
  const _DiffBadge({required this.label, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, fontFamily: 'monospace', color: color)),
    );
  }
}
