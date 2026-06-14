enum SyncStatus {
  notConfigured,
  notInitialized,
  idle,
  checking,
  syncing,
  synced,
  localModified,
  remoteChanged,
  conflict,
  error,
}

class SyncInfo {
  final SyncStatus status;
  final String? remoteUrl;
  final String? branch;
  final DateTime? lastSyncAt;
  final String? lastCommitHash;
  final int ahead;
  final int behind;
  final String? errorMessage;

  const SyncInfo({
    required this.status,
    this.remoteUrl,
    this.branch,
    this.lastSyncAt,
    this.lastCommitHash,
    this.ahead = 0,
    this.behind = 0,
    this.errorMessage,
  });

  SyncInfo copyWith({
    SyncStatus? status,
    String? remoteUrl,
    String? branch,
    DateTime? lastSyncAt,
    String? lastCommitHash,
    int? ahead,
    int? behind,
    String? errorMessage,
  }) {
    return SyncInfo(
      status: status ?? this.status,
      remoteUrl: remoteUrl ?? this.remoteUrl,
      branch: branch ?? this.branch,
      lastSyncAt: lastSyncAt ?? this.lastSyncAt,
      lastCommitHash: lastCommitHash ?? this.lastCommitHash,
      ahead: ahead ?? this.ahead,
      behind: behind ?? this.behind,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

abstract class GitRepositoryService {
  Future<SyncInfo> getStatus();
  Future<SyncInfo> sync();
  Future<void> setRemoteUrl(String url);
  Future<List<GitCommitInfo>> getFileHistory(String relativePath);
  Future<String?> readFileAtCommit(String relativePath, String commitHash);
  Future<List<GitDiffLine>> getFileDiff(String relativePath, String commitHash);
}

class GitDiffLine {
  final String kind;    // "add", "delete"
  final int line;
  final String text;
  const GitDiffLine({required this.kind, required this.line, required this.text});
}

class GitCommitInfo {
  final String hash;
  final String shortHash;
  final String message;
  final String author;
  final DateTime timestamp;

  const GitCommitInfo({
    required this.hash,
    required this.shortHash,
    required this.message,
    required this.author,
    required this.timestamp,
  });
}
