import 'dart:async';
import '../../domain/repositories/git_repository_service.dart';
import '../db/sync_state_dao.dart';
import '../db/settings_dao.dart';

class FakeGitRepositoryService implements GitRepositoryService {
  final SyncStateDao _syncDao;
  final SettingsDao _settingsDao;

  FakeGitRepositoryService(this._syncDao, this._settingsDao);

  @override
  Future<SyncInfo> getStatus() async {
    final remoteUrl = await _settingsDao.getValue('git_remote_url');
    final state = await _syncDao.get();

    if (remoteUrl == null || remoteUrl.isEmpty) {
      return const SyncInfo(status: SyncStatus.notConfigured);
    }

    if (state == null) {
      return SyncInfo(status: SyncStatus.notInitialized, remoteUrl: remoteUrl);
    }

    return SyncInfo(
      status: _parseStatus(state['status'] as String),
      remoteUrl: remoteUrl,
      branch: state['branch'] as String?,
      lastSyncAt: state['last_sync_at'] != null ? DateTime.parse(state['last_sync_at'] as String) : null,
      lastCommitHash: state['last_commit_hash'] as String?,
      ahead: state['ahead'] as int? ?? 0,
      behind: state['behind'] as int? ?? 0,
      errorMessage: state['error_message'] as String?,
    );
  }

  @override
  Future<SyncInfo> sync() async {
    final remoteUrl = await _settingsDao.getValue('git_remote_url');
    if (remoteUrl == null || remoteUrl.isEmpty) {
      return const SyncInfo(status: SyncStatus.notConfigured);
    }

    await _syncDao.upsert({'id': 'main', 'status': 'checking', 'remote_url': remoteUrl});
    await Future.delayed(const Duration(milliseconds: 500));

    await _syncDao.upsert({'id': 'main', 'status': 'syncing', 'remote_url': remoteUrl});
    await Future.delayed(const Duration(milliseconds: 800));

    final commitHash = 'fake_${DateTime.now().millisecondsSinceEpoch.toRadixString(16)}';
    await _syncDao.upsert({
      'id': 'main',
      'status': 'synced',
      'remote_url': remoteUrl,
      'branch': 'main',
      'last_sync_at': DateTime.now().toIso8601String(),
      'last_commit_hash': commitHash,
      'ahead': 0,
      'behind': 0,
    });

    return SyncInfo(
      status: SyncStatus.synced,
      remoteUrl: remoteUrl,
      branch: 'main',
      lastSyncAt: DateTime.now(),
      lastCommitHash: commitHash,
    );
  }

  @override
  Future<void> setRemoteUrl(String url) async {
    await _settingsDao.setValue('git_remote_url', url);
  }

  @override
  Future<List<GitCommitInfo>> getFileHistory(String relativePath) async {
    return [];
  }

  @override
  Future<String?> readFileAtCommit(String relativePath, String commitHash) async {
    return null;
  }

  @override
  Future<List<GitDiffLine>> getFileDiff(String relativePath, String commitHash) async {
    return [];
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
