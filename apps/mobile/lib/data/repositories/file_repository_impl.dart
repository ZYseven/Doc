import 'dart:convert';
import 'dart:io';
import 'package:path_provider/path_provider.dart';
import '../../../core/utils/hash_utils.dart';

class TrashEntry {
  final String id;
  final String originalRelativePath;
  final String trashRelativePath;
  final String fileName;
  final DateTime deletedAt;
  final int size;
  final bool isDirectory;

  TrashEntry({
    required this.id,
    required this.originalRelativePath,
    required this.trashRelativePath,
    required this.fileName,
    required this.deletedAt,
    this.size = 0,
    this.isDirectory = false,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'originalRelativePath': originalRelativePath,
    'trashRelativePath': trashRelativePath,
    'fileName': fileName,
    'deletedAt': deletedAt.toIso8601String(),
    'size': size,
    'isDirectory': isDirectory,
  };

  factory TrashEntry.fromJson(Map<String, dynamic> json) => TrashEntry(
    id: json['id'] as String,
    originalRelativePath: json['originalRelativePath'] as String,
    trashRelativePath: json['trashRelativePath'] as String,
    fileName: json['fileName'] as String,
    deletedAt: DateTime.parse(json['deletedAt'] as String),
    size: json['size'] as int? ?? 0,
    isDirectory: json['isDirectory'] as bool? ?? false,
  );
}

class TrashCleanupResult {
  final int deletedCount;
  final int failedCount;
  final List<String> failedPaths;
  const TrashCleanupResult({this.deletedCount = 0, this.failedCount = 0, this.failedPaths = const []});
}

class FileRepositoryImpl {
  Directory? _workspaceDir;
  Directory? _trashDir;
  List<TrashEntry> _trashManifest = [];

  Directory get workspaceDir => _workspaceDir!;
  Directory get trashDir => _trashDir!;

  Future<void> ensureWorkspaceReady() async {
    final appDir = await getApplicationDocumentsDirectory();
    _workspaceDir = Directory('${appDir.path}/doc/workspace');
    _trashDir = Directory('${appDir.path}/doc/trash');
    if (!await _workspaceDir!.exists()) {
      await _workspaceDir!.create(recursive: true);
    }
    if (!await _trashDir!.exists()) {
      await _trashDir!.create(recursive: true);
    }
    await _loadTrashManifest();
  }

  // --- File Listing ---

  Future<List<DocFileNode>> listFiles() async {
    await ensureWorkspaceReady();
    final entries = <DocFileNode>[];
    await for (final entity in _workspaceDir!.list(followLinks: false)) {
      if (_shouldIgnore(entity)) continue;
      final name = entity.path.split(Platform.pathSeparator).last;
      if (entity is Directory) {
        final children = await _listDir(entity);
        entries.add(DocFileNode(name: name, isFolder: true, relativePath: _relativePath(entity.path), children: children));
      } else if (entity is File) {
        final stat = await entity.stat();
        final ext = _extension(name);
        if (!_isEditable(ext)) continue;
        final content = await entity.readAsString();
        entries.add(DocFileNode(
          name: name,
          isFolder: false,
          relativePath: _relativePath(entity.path),
          size: stat.size,
          mtime: stat.modified,
          contentHash: HashUtils.simpleHash(content),
        ));
      }
    }
    entries.sort((a, b) {
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;
      return a.name.compareTo(b.name);
    });
    return entries;
  }

  Future<List<DocFileNode>> _listDir(Directory dir) async {
    final entries = <DocFileNode>[];
    await for (final entity in dir.list(followLinks: false)) {
      if (_shouldIgnore(entity)) continue;
      final name = entity.path.split(Platform.pathSeparator).last;
      if (entity is File) {
        final ext = _extension(name);
        if (!_isEditable(ext)) continue;
        final stat = await entity.stat();
        final content = await entity.readAsString();
        entries.add(DocFileNode(
          name: name,
          isFolder: false,
          relativePath: _relativePath(entity.path),
          size: stat.size,
          mtime: stat.modified,
          contentHash: HashUtils.simpleHash(content),
        ));
      } else if (entity is Directory) {
        final children = await _listDir(entity);
        entries.add(DocFileNode(
          name: name,
          isFolder: true,
          relativePath: _relativePath(entity.path),
          children: children,
        ));
      }
    }
    entries.sort((a, b) {
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;
      return a.name.compareTo(b.name);
    });
    return entries;
  }

  // --- Open / Save ---

  Future<String> openFile(String relativePath) async {
    await ensureWorkspaceReady();
    final file = File('${_workspaceDir!.path}${Platform.pathSeparator}$relativePath');
    if (!await file.exists()) {
      throw Exception('File not found: $relativePath');
    }
    return file.readAsString();
  }

  Future<void> saveFile({
    required String relativePath,
    required String content,
  }) async {
    await ensureWorkspaceReady();
    final file = File('${_workspaceDir!.path}${Platform.pathSeparator}$relativePath');
    await file.parent.create(recursive: true);
    await file.writeAsString(content);
  }

  // --- Create ---

  Future<String> createFile({
    String parentPath = '',
    required String fileName,
    String content = '',
  }) async {
    await ensureWorkspaceReady();
    final safeName = _sanitizeFileName(fileName);
    final fullPath = parentPath.isEmpty ? safeName : '$parentPath/$safeName';
    final filePath = '${_workspaceDir!.path}${Platform.pathSeparator}$fullPath';
    final file = File(filePath);
    if (await file.exists()) {
      final autoName = await _autoNumberName(safeName);
      final autoFullPath = parentPath.isEmpty ? autoName : '$parentPath/$autoName';
      final autoPath = '${_workspaceDir!.path}${Platform.pathSeparator}$autoFullPath';
      final autoFile = File(autoPath);
      await autoFile.writeAsString(content);
      return _relativePath(autoPath);
    }
    await file.parent.create(recursive: true);
    await file.writeAsString(content);
    return _relativePath(filePath);
  }

  Future<String> createFolder({
    String parentPath = '',
    required String folderName,
  }) async {
    await ensureWorkspaceReady();
    final safeName = _sanitizeFileName(folderName);
    final fullPath = parentPath.isEmpty ? safeName : '$parentPath/$safeName';
    final dirPath = '${_workspaceDir!.path}${Platform.pathSeparator}$fullPath';
    final dir = Directory(dirPath);
    if (await dir.exists()) {
      final autoName = await _autoNumberNameFolder(safeName);
      final autoFullPath = parentPath.isEmpty ? autoName : '$parentPath/$autoName';
      final autoPath = '${_workspaceDir!.path}${Platform.pathSeparator}$autoFullPath';
      await Directory(autoPath).create(recursive: true);
      return _relativePath(autoPath);
    }
    await dir.create(recursive: true);
    return _relativePath(dirPath);
  }

  // --- Rename ---

  Future<void> rename({
    required String relativePath,
    required String newName,
  }) async {
    await ensureWorkspaceReady();
    final safeName = _sanitizeFileName(newName);
    final parts = relativePath.split('/');
    parts[parts.length - 1] = safeName;
    final newRelativePath = parts.join('/');
    final oldPath = '${_workspaceDir!.path}${Platform.pathSeparator}$relativePath';
    final newPath = '${_workspaceDir!.path}${Platform.pathSeparator}$newRelativePath';
    final newFile = File(newPath);
    if (await newFile.exists()) {
      throw Exception('A file with that name already exists');
    }
    final newDir = Directory(newPath);
    if (await newDir.exists()) {
      throw Exception('A folder with that name already exists');
    }
    final oldEntity = FileSystemEntity.typeSync(oldPath) == FileSystemEntityType.directory
        ? Directory(oldPath)
        : File(oldPath);
    await oldEntity.rename(newPath);
  }

  // --- Move ---

  Future<void> move({
    required String sourceRelativePath,
    required String targetFolderRelativePath,
  }) async {
    await ensureWorkspaceReady();
    if (sourceRelativePath == targetFolderRelativePath) return;
    if (targetFolderRelativePath.startsWith('$sourceRelativePath/')) {
      throw Exception('Cannot move a folder into its own subdirectory');
    }
    final srcPath = '${_workspaceDir!.path}${Platform.pathSeparator}$sourceRelativePath';
    final name = sourceRelativePath.split('/').last;
    final destDirPath = targetFolderRelativePath.isEmpty
        ? _workspaceDir!.path
        : '${_workspaceDir!.path}${Platform.pathSeparator}$targetFolderRelativePath';
    final destDir = Directory(destDirPath);
    if (!await destDir.exists()) {
      throw Exception('Target folder does not exist');
    }
    var destName = name;
    var destPath = '$destDirPath${Platform.pathSeparator}$destName';
    if (await File(destPath).exists() || await Directory(destPath).exists()) {
      destName = await _autoNumberNameInDir(destDirPath, name);
      destPath = '$destDirPath${Platform.pathSeparator}$destName';
    }
    final srcEntity = FileSystemEntity.typeSync(srcPath) == FileSystemEntityType.directory
        ? Directory(srcPath)
        : File(srcPath);
    await srcEntity.rename(destPath);
  }

  Future<List<String>> listFolders() async {
    await ensureWorkspaceReady();
    final folders = <String>[''];
    void scan(Directory dir, String prefix) {
      for (final entity in dir.listSync(followLinks: false)) {
        if (entity is Directory) {
          final name = entity.path.split(Platform.pathSeparator).last;
          if (name.startsWith('.')) continue;
          final rel = prefix.isEmpty ? name : '$prefix/$name';
          folders.add(rel);
          scan(entity, rel);
        }
      }
    }
    scan(_workspaceDir!, '');
    return folders;
  }

  // --- Trash ---

  Future<TrashEntry> moveToTrash({
    required String relativePath,
  }) async {
    await ensureWorkspaceReady();
    final srcPath = '${_workspaceDir!.path}${Platform.pathSeparator}$relativePath';
    final srcEntity = FileSystemEntity.typeSync(srcPath);
    final isDir = srcEntity == FileSystemEntityType.directory;
    final src = isDir ? Directory(srcPath) : File(srcPath);
    if (!await src.exists()) {
      throw Exception('File not found: $relativePath');
    }

    final name = relativePath.split('/').last;
    final dateStr = '${DateTime.now().year}-${_pad(DateTime.now().month)}-${_pad(DateTime.now().day)}';
    final trashDateDir = '${_trashDir!.path}${Platform.pathSeparator}$dateStr';
    await Directory(trashDateDir).create(recursive: true);

    final trashName = await _autoNumberNameInDir(trashDateDir, name);
    final trashPath = '$trashDateDir${Platform.pathSeparator}$trashName';
    final stat = await src.stat();

    await src.rename(trashPath);

    final entry = TrashEntry(
      id: DateTime.now().millisecondsSinceEpoch.toString(),
      originalRelativePath: relativePath,
      trashRelativePath: '$dateStr/$trashName',
      fileName: name,
      deletedAt: DateTime.now(),
      size: stat.size,
      isDirectory: isDir,
    );
    _trashManifest.add(entry);
    await _saveTrashManifest();
    return entry;
  }

  Future<List<TrashEntry>> listTrash() async {
    await ensureWorkspaceReady();
    final valid = <TrashEntry>[];
    for (final entry in _trashManifest) {
      final trashPath = '${_trashDir!.path}${Platform.pathSeparator}${entry.trashRelativePath}';
      if (await File(trashPath).exists() || await Directory(trashPath).exists()) {
        valid.add(entry);
      }
    }
    if (valid.length != _trashManifest.length) {
      _trashManifest = valid;
      await _saveTrashManifest();
    }
    return valid;
  }

  Future<String> restoreTrashEntry(String id) async {
    await ensureWorkspaceReady();
    final idx = _trashManifest.indexWhere((e) => e.id == id);
    if (idx == -1) throw Exception('Trash entry not found');
    final entry = _trashManifest[idx];
    final trashPath = '${_trashDir!.path}${Platform.pathSeparator}${entry.trashRelativePath}';
    if (!await File(trashPath).exists() && !await Directory(trashPath).exists()) {
      throw Exception('File no longer exists in trash');
    }

    var restorePath = '${_workspaceDir!.path}${Platform.pathSeparator}${entry.originalRelativePath}';
    if (await File(restorePath).exists() || await Directory(restorePath).exists()) {
      final name = entry.fileName;
      final autoName = await _autoNumberName(name);
      final parts = entry.originalRelativePath.split('/');
      parts[parts.length - 1] = autoName;
      restorePath = '${_workspaceDir!.path}${Platform.pathSeparator}${parts.join('/')}';
    }

    await Directory(restorePath).parent.create(recursive: true);
    final src = FileSystemEntity.typeSync(trashPath) == FileSystemEntityType.directory
        ? Directory(trashPath)
        : File(trashPath);
    await src.rename(restorePath);

    _trashManifest.removeAt(idx);
    await _saveTrashManifest();
    return _relativePath(restorePath);
  }

  Future<void> deleteTrashEntryPermanently(String id) async {
    await ensureWorkspaceReady();
    final idx = _trashManifest.indexWhere((e) => e.id == id);
    if (idx == -1) return;
    final entry = _trashManifest[idx];
    final trashPath = '${_trashDir!.path}${Platform.pathSeparator}${entry.trashRelativePath}';
    final entity = FileSystemEntity.typeSync(trashPath) == FileSystemEntityType.directory
        ? Directory(trashPath)
        : File(trashPath);
    if (await entity.exists()) {
      if (entity is Directory) {
        await entity.delete(recursive: true);
      } else {
        await entity.delete();
      }
    }
    _trashManifest.removeAt(idx);
    await _saveTrashManifest();
  }

  Future<void> emptyTrash() async {
    await ensureWorkspaceReady();
    for (final entry in _trashManifest) {
      final trashPath = '${_trashDir!.path}${Platform.pathSeparator}${entry.trashRelativePath}';
      final entity = FileSystemEntity.typeSync(trashPath) == FileSystemEntityType.directory
          ? Directory(trashPath)
          : File(trashPath);
      if (await entity.exists()) {
        if (entity is Directory) {
          await entity.delete(recursive: true);
        } else {
          await entity.delete();
        }
      }
    }
    _trashManifest.clear();
    await _saveTrashManifest();
  }

  Future<TrashCleanupResult> cleanupExpiredTrash({Duration retention = const Duration(days: 7)}) async {
    await ensureWorkspaceReady();
    final cutoff = DateTime.now().subtract(retention);
    final expired = _trashManifest.where((e) => e.deletedAt.isBefore(cutoff)).toList();
    int deleted = 0;
    int failed = 0;
    final failedPaths = <String>[];
    for (final entry in expired) {
      try {
        final trashPath = '${_trashDir!.path}${Platform.pathSeparator}${entry.trashRelativePath}';
        final entity = FileSystemEntity.typeSync(trashPath) == FileSystemEntityType.directory
            ? Directory(trashPath) : File(trashPath);
        if (await entity.exists()) {
          entity is Directory ? await entity.delete(recursive: true) : await entity.delete();
        }
        _trashManifest.removeWhere((e) => e.id == entry.id);
        deleted++;
      } catch (e) {
        failed++;
        failedPaths.add(entry.trashRelativePath);
      }
    }
    if (expired.isNotEmpty) await _saveTrashManifest();
    return TrashCleanupResult(deletedCount: deleted, failedCount: failed, failedPaths: failedPaths);
  }

  // --- Search ---

  // --- Full-text Search ---

  Future<List<FileSearchResult>> searchFilesAndContent(String query) async {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return [];
    final results = <FileSearchResult>[];
    await _searchDir(_workspaceDir!, q, results, '');
    results.sort((a, b) {
      if (a.matchedTitle && !b.matchedTitle) return -1;
      if (!a.matchedTitle && b.matchedTitle) return 1;
      return 0;
    });
    return results.take(50).toList();
  }

  Future<void> _searchDir(Directory dir, String q, List<FileSearchResult> results, String prefix) async {
    await for (final entity in dir.list(followLinks: false)) {
      if (_shouldIgnore(entity)) continue;
      final name = entity.path.split(Platform.pathSeparator).last;
      final rel = prefix.isEmpty ? name : '$prefix/$name';
      if (entity is File) {
        final ext = _extension(name);
        if (!_isEditable(ext)) continue;
        final matchedTitle = name.toLowerCase().contains(q);
        String? snippet;
        var matchedContent = false;
        try {
          final content = await entity.readAsString();
          final idx = content.toLowerCase().indexOf(q);
          if (idx >= 0) {
            matchedContent = true;
            final start = (idx - 40).clamp(0, content.length);
            final end = (idx + q.length + 40).clamp(0, content.length);
            snippet = content.substring(start, end).replaceAll('\n', ' ').replaceAll('\r', '');
            if (start > 0) snippet = '...$snippet';
            if (end < content.length) snippet = '$snippet...';
          }
        } catch (_) {}
        if (matchedTitle || matchedContent) {
          results.add(FileSearchResult(
            relativePath: rel,
            fileName: name,
            snippet: snippet,
            matchedTitle: matchedTitle,
            matchedContent: matchedContent,
          ));
        }
      } else if (entity is Directory) {
        final matchedTitle = name.toLowerCase().contains(q);
        if (matchedTitle) {
          results.add(FileSearchResult(
            relativePath: rel,
            fileName: name,
            snippet: null,
            matchedTitle: true,
            matchedContent: false,
            isFolder: true,
          ));
        }
        await _searchDir(entity, q, results, rel);
      }
    }
  }

  // --- Trash Manifest ---

  Future<void> _loadTrashManifest() async {
    final manifestFile = File('${_trashDir!.path}${Platform.pathSeparator}manifest.json');
    if (await manifestFile.exists()) {
      final content = await manifestFile.readAsString();
      final list = jsonDecode(content) as List;
      _trashManifest = list.map((e) => TrashEntry.fromJson(e as Map<String, dynamic>)).toList();
    } else {
      _trashManifest = [];
    }
  }

  Future<void> _saveTrashManifest() async {
    final manifestFile = File('${_trashDir!.path}${Platform.pathSeparator}manifest.json');
    final json = _trashManifest.map((e) => e.toJson()).toList();
    await manifestFile.writeAsString(jsonEncode(json));
  }

  // --- Helpers ---

  bool _shouldIgnore(FileSystemEntity entity) {
    final name = entity.path.split(Platform.pathSeparator).last;
    if (name.startsWith('.')) return true;
    if (name == '.git' || name == '.doc-trash') return true;
    return false;
  }

  bool _isEditable(String ext) {
    return ext == 'md' || ext == 'markdown' || ext == 'txt';
  }

  String _extension(String name) {
    final dotIndex = name.lastIndexOf('.');
    return dotIndex > 0 ? name.substring(dotIndex + 1).toLowerCase() : '';
  }

  String _relativePath(String fullPath) {
    final workspace = _workspaceDir!.path;
    if (fullPath.startsWith(workspace)) {
      return fullPath.substring(workspace.length + 1).replaceAll('\\', '/');
    }
    return fullPath;
  }

  String _sanitizeFileName(String name) {
    return name.replaceAll(RegExp(r'[<>:"/\\|?*]'), '_');
  }

  String _pad(int n) => n.toString().padLeft(2, '0');

  Future<String> _autoNumberName(String baseName) async {
    final dotIndex = baseName.lastIndexOf('.');
    String namePart;
    String extPart;
    if (dotIndex > 0) {
      namePart = baseName.substring(0, dotIndex);
      extPart = baseName.substring(dotIndex);
    } else {
      namePart = baseName;
      extPart = '';
    }
    final match = RegExp(r'^(.*?)\s*\((\d+)\)$').firstMatch(namePart);
    String base;
    int counter;
    if (match != null) {
      base = match.group(1)!;
      counter = int.parse(match.group(2)!) + 1;
    } else {
      base = namePart;
      counter = 1;
    }
    while (true) {
      final candidate = '$base ($counter)$extPart';
      final path = '${_workspaceDir!.path}${Platform.pathSeparator}$candidate';
      if (!await File(path).exists() && !await Directory(path).exists()) return candidate;
      counter++;
    }
  }

  Future<String> _autoNumberNameFolder(String baseName) async {
    final match = RegExp(r'^(.*?)\s*\((\d+)\)$').firstMatch(baseName);
    String base;
    int counter;
    if (match != null) {
      base = match.group(1)!;
      counter = int.parse(match.group(2)!) + 1;
    } else {
      base = baseName;
      counter = 1;
    }
    while (true) {
      final candidate = '$base ($counter)';
      final path = '${_workspaceDir!.path}${Platform.pathSeparator}$candidate';
      if (!await File(path).exists() && !await Directory(path).exists()) return candidate;
      counter++;
    }
  }

  Future<String> _autoNumberNameInDir(String dirPath, String baseName) async {
    final dotIndex = baseName.lastIndexOf('.');
    String namePart;
    String extPart;
    if (dotIndex > 0) {
      namePart = baseName.substring(0, dotIndex);
      extPart = baseName.substring(dotIndex);
    } else {
      namePart = baseName;
      extPart = '';
    }
    final match = RegExp(r'^(.*?)\s*\((\d+)\)$').firstMatch(namePart);
    String base;
    int counter;
    if (match != null) {
      base = match.group(1)!;
      counter = int.parse(match.group(2)!) + 1;
    } else {
      base = namePart;
      counter = 1;
    }
    while (true) {
      final candidate = '$base ($counter)$extPart';
      final path = '$dirPath${Platform.pathSeparator}$candidate';
      if (!await File(path).exists() && !await Directory(path).exists()) return candidate;
      counter++;
    }
  }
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

class FileSearchResult {
  final String relativePath;
  final String fileName;
  final String? snippet;
  final bool matchedTitle;
  final bool matchedContent;
  final bool isFolder;

  FileSearchResult({
    required this.relativePath,
    required this.fileName,
    this.snippet,
    this.matchedTitle = false,
    this.matchedContent = false,
    this.isFolder = false,
  });
}
