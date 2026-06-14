import 'package:flutter/services.dart';
import '../../domain/repositories/git_repository_service.dart';
import '../db/sync_state_dao.dart';
import '../db/settings_dao.dart';
import '../local/secure_storage_service.dart';

class JGitRepositoryService implements GitRepositoryService {
  static const _channel = MethodChannel('com.doc.mobile/git');
  final SyncStateDao _syncDao;
  final SettingsDao _settingsDao;
  final SecureStorageService _secureStorage;
  final String _workspacePath;

  JGitRepositoryService(this._syncDao, this._settingsDao, this._secureStorage, this._workspacePath);

  @override
  Future<SyncInfo> getStatus() async {
    final remoteUrl = await _settingsDao.getValue('git_remote_url');
    if (remoteUrl == null || remoteUrl.isEmpty) {
      return const SyncInfo(status: SyncStatus.notConfigured);
    }

    try {
      final result = await _channel.invokeMethod<Map>('git.status', {
        'repoPath': _workspacePath,
      });

      if (result == null) return SyncInfo(status: SyncStatus.error, remoteUrl: remoteUrl);

      final isGitRepo = result['isGitRepo'] as bool? ?? false;
      if (!isGitRepo) {
        return SyncInfo(status: SyncStatus.notInitialized, remoteUrl: remoteUrl);
      }

      final statusStr = result['status'] as String? ?? 'error';
      final status = _parseStatus(statusStr);

      final branch = result['branch'] as String?;
      final head = result['head'] as String?;

      await _syncDao.upsert({
        'id': 'main',
        'status': statusStr,
        'remote_url': remoteUrl,
        'branch': branch,
        'last_commit_hash': head,
      });

      return SyncInfo(
        status: status,
        remoteUrl: remoteUrl,
        branch: branch,
        lastCommitHash: head,
      );
    } catch (e) {
      return SyncInfo(status: SyncStatus.error, remoteUrl: remoteUrl, errorMessage: e.toString());
    }
  }

  @override
  Future<SyncInfo> sync() async {
    final remoteUrl = await _settingsDao.getValue('git_remote_url');
    if (remoteUrl == null || remoteUrl.isEmpty) {
      return const SyncInfo(status: SyncStatus.notConfigured);
    }

    final token = await _secureStorage.getGitToken();
    if (token == null || token.isEmpty) {
      await _syncDao.upsert({
        'id': 'main',
        'status': 'notConfigured',
        'remote_url': remoteUrl,
        'error_message': 'Git token is not configured.',
      });
      return SyncInfo(status: SyncStatus.notConfigured, remoteUrl: remoteUrl, errorMessage: 'Git token is not configured.');
    }

    final branch = 'main';

    await _syncDao.upsert({'id': 'main', 'status': 'checking', 'remote_url': remoteUrl});

    try {
      final statusResult = await _channel.invokeMethod<Map>('git.status', {
        'repoPath': _workspacePath,
      });

      final isGitRepo = statusResult?['isGitRepo'] as bool? ?? false;

      if (!isGitRepo) {
        await _syncDao.upsert({'id': 'main', 'status': 'syncing', 'remote_url': remoteUrl});
        final cloneResult = await _channel.invokeMethod<Map>('git.clone', {
          'repoPath': _workspacePath,
          'remoteUrl': remoteUrl,
          'token': token,
          'branch': branch,
        });

        if (cloneResult?['ok'] == true) {
          await _syncDao.upsert({
            'id': 'main',
            'status': 'synced',
            'remote_url': remoteUrl,
            'branch': branch,
            'last_sync_at': DateTime.now().toIso8601String(),
          });
          return SyncInfo(status: SyncStatus.synced, remoteUrl: remoteUrl, branch: branch, lastSyncAt: DateTime.now());
        } else {
          final code = cloneResult?['code'] as String? ?? 'CLONE_FAILED';
          final message = cloneResult?['message'] as String? ?? 'Clone failed';
          await _syncDao.upsert({
            'id': 'main',
            'status': 'error',
            'remote_url': remoteUrl,
            'error_message': '$code: $message',
          });
          return SyncInfo(status: SyncStatus.error, remoteUrl: remoteUrl, errorMessage: message);
        }
      }

      await _syncDao.upsert({'id': 'main', 'status': 'syncing', 'remote_url': remoteUrl});
      final syncResult = await _channel.invokeMethod<Map>('git.sync', {
        'repoPath': _workspacePath,
        'remoteUrl': remoteUrl,
        'token': token,
        'branch': branch,
        'commitMessage': 'Doc mobile sync from Android',
      });

      if (syncResult?['ok'] == true) {
        final head = syncResult?['head'] as String?;
        await _syncDao.upsert({
          'id': 'main',
          'status': 'synced',
          'remote_url': remoteUrl,
          'branch': branch,
          'last_sync_at': DateTime.now().toIso8601String(),
          'last_commit_hash': head,
          'ahead': 0,
          'behind': 0,
        });
        return SyncInfo(
          status: SyncStatus.synced,
          remoteUrl: remoteUrl,
          branch: branch,
          lastSyncAt: DateTime.now(),
          lastCommitHash: head,
        );
      } else {
        final statusStr = syncResult?['status'] as String? ?? 'error';
        final code = syncResult?['code'] as String? ?? 'UNKNOWN';
        final message = syncResult?['message'] as String? ?? 'Sync failed';
        final status = _parseStatus(statusStr);
        await _syncDao.upsert({
          'id': 'main',
          'status': statusStr,
          'remote_url': remoteUrl,
          'error_message': '$code: $message',
        });
        return SyncInfo(status: status, remoteUrl: remoteUrl, branch: branch, errorMessage: message);
      }
    } catch (e) {
      await _syncDao.upsert({
        'id': 'main',
        'status': 'error',
        'remote_url': remoteUrl,
        'error_message': e.toString(),
      });
      return SyncInfo(status: SyncStatus.error, remoteUrl: remoteUrl, errorMessage: e.toString());
    }
  }

  @override
  Future<void> setRemoteUrl(String url) async {
    await _settingsDao.setValue('git_remote_url', url);
  }

  @override
  Future<List<GitCommitInfo>> getFileHistory(String relativePath) async {
    try {
      final result = await _channel.invokeMethod<Map>('git.fileHistory', {
        'repoPath': _workspacePath,
        'relativePath': relativePath,
      });
      if (result?['ok'] != true) return [];
      final commits = result?['commits'] as List<dynamic>? ?? [];
      return commits.map((c) => GitCommitInfo(
        hash: c['hash'] ?? '',
        shortHash: c['shortHash'] ?? '',
        message: c['message'] ?? '',
        author: c['author'] ?? '',
        timestamp: DateTime.fromMillisecondsSinceEpoch((c['timestamp'] as num?)?.toInt() ?? 0),
      )).toList();
    } catch (_) {
      return [];
    }
  }

  @override
  Future<String?> readFileAtCommit(String relativePath, String commitHash) async {
    try {
      final result = await _channel.invokeMethod<Map>('git.readFileAtCommit', {
        'repoPath': _workspacePath,
        'relativePath': relativePath,
        'commitHash': commitHash,
      });
      if (result?['ok'] != true) return null;
      return result?['content'] as String?;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<List<GitDiffLine>> getFileDiff(String relativePath, String commitHash) async {
    try {
      final result = await _channel.invokeMethod<Map>('git.fileDiff', {
        'repoPath': _workspacePath,
        'relativePath': relativePath,
        'commitHash': commitHash,
      });
      if (result?['ok'] != true) return [];
      final lines = result?['lines'] as List<dynamic>? ?? [];
      return lines.map((l) => GitDiffLine(
        kind: l['kind'] ?? '',
        line: (l['line'] as num?)?.toInt() ?? 0,
        text: l['text'] ?? '',
      )).toList();
    } catch (_) {
      return [];
    }
  }

  SyncStatus _parseStatus(String s) {
    switch (s) {
      case 'notConfigured': return SyncStatus.notConfigured;
      case 'notInitialized': return SyncStatus.notInitialized;
      case 'idle': return SyncStatus.idle;
      case 'checking': return SyncStatus.checking;
      case 'syncing': return SyncStatus.syncing;
      case 'synced': return SyncStatus.synced;
      case 'localModified': return SyncStatus.localModified;
      case 'remoteChanged': return SyncStatus.remoteChanged;
      case 'conflict': return SyncStatus.conflict;
      case 'error': return SyncStatus.error;
      default: return SyncStatus.idle;
    }
  }
}
