class TrashEntry {
  final String id;
  final String originalRelPath;
  final String trashRelPath;
  final String fileName;
  final DateTime deletedAt;
  final int size;
  final bool isDirectory;

  const TrashEntry({
    required this.id,
    required this.originalRelPath,
    required this.trashRelPath,
    required this.fileName,
    required this.deletedAt,
    this.size = 0,
    this.isDirectory = false,
  });
}
