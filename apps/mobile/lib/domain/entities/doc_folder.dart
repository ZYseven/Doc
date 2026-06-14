class DocFolder {
  final String id;
  final String relativePath;
  final String name;
  final List<DocFolder> children;
  final List<String> fileIds;

  const DocFolder({
    required this.id,
    required this.relativePath,
    required this.name,
    this.children = const [],
    this.fileIds = const [],
  });
}
