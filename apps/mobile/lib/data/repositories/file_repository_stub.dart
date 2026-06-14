abstract class FileRepositoryImpl {
  Future<void> ensureWorkspaceReady();
  Future<List<DocFileNode>> listFiles();
  Future<String> openFile(String relativePath);
  Future<String> createFile({required String fileName, String content = ''});
  Future<void> saveFile({required String relativePath, required String content});
}

class DocFileNode {
  final String name;
  final bool isFolder;
  final String? relativePath;
  final int size;
  final DateTime? mtime;
  final String? contentHash;
  final List<DocFileNode> children;

  DocFileNode({
    required this.name,
    required this.isFolder,
    this.relativePath,
    this.size = 0,
    this.mtime,
    this.contentHash,
    this.children = const [],
  });
}
