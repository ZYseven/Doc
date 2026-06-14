class DocFile {
  final String id;
  final String relativePath;
  final String fileName;
  final String extension;
  final int size;
  final DateTime mtime;
  final String? contentHash;
  final SyncStatus syncStatus;
  final DateTime? lastOpenedAt;
  final DateTime createdAt;
  final DateTime updatedAt;

  const DocFile({
    required this.id,
    required this.relativePath,
    required this.fileName,
    required this.extension,
    required this.size,
    required this.mtime,
    this.contentHash,
    this.syncStatus = SyncStatus.unknown,
    this.lastOpenedAt,
    required this.createdAt,
    required this.updatedAt,
  });

  DocFile copyWith({
    String? contentHash,
    SyncStatus? syncStatus,
    DateTime? lastOpenedAt,
    DateTime? updatedAt,
  }) {
    return DocFile(
      id: id,
      relativePath: relativePath,
      fileName: fileName,
      extension: extension,
      size: size,
      mtime: mtime,
      contentHash: contentHash ?? this.contentHash,
      syncStatus: syncStatus ?? this.syncStatus,
      lastOpenedAt: lastOpenedAt ?? this.lastOpenedAt,
      createdAt: createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}

enum SyncStatus {
  unknown,
  synced,
  modified,
  added,
  deleted,
  conflicted,
}
