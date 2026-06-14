enum AppSyncStatus {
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
  final AppSyncStatus status;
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
    AppSyncStatus? status,
    DateTime? lastSyncAt,
    String? lastCommitHash,
    int? ahead,
    int? behind,
    String? errorMessage,
  }) {
    return SyncInfo(
      status: status ?? this.status,
      remoteUrl: remoteUrl,
      branch: branch,
      lastSyncAt: lastSyncAt ?? this.lastSyncAt,
      lastCommitHash: lastCommitHash ?? this.lastCommitHash,
      ahead: ahead ?? this.ahead,
      behind: behind ?? this.behind,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}
