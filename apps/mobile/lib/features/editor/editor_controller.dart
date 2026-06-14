import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../data/repositories/file_repository_impl.dart';
import '../../data/repositories/settings_repository.dart';
import '../../data/providers.dart';
import '../../core/utils/document_stats.dart';

enum EditorMode { preview, source }

class EditorState {
  final String? relativePath;
  final String content;
  final bool isDirty;
  final bool isUntitled;
  final EditorMode mode;
  final bool isLoading;
  final String? errorMessage;
  final double fontSize;
  final bool monospaceEnabled;

  const EditorState({
    this.relativePath,
    this.content = '',
    this.isDirty = false,
    this.isUntitled = true,
    this.mode = EditorMode.preview,
    this.isLoading = false,
    this.errorMessage,
    this.fontSize = 16,
    this.monospaceEnabled = false,
  });

  String get displayName {
    if (relativePath == null) return '未命名';
    return relativePath!.split('/').last;
  }

  DocumentStats get stats => DocumentStats.fromContent(content);

  EditorState copyWith({
    String? relativePath,
    String? content,
    bool? isDirty,
    bool? isUntitled,
    EditorMode? mode,
    bool? isLoading,
    String? errorMessage,
    double? fontSize,
    bool? monospaceEnabled,
  }) {
    return EditorState(
      relativePath: relativePath ?? this.relativePath,
      content: content ?? this.content,
      isDirty: isDirty ?? this.isDirty,
      isUntitled: isUntitled ?? this.isUntitled,
      mode: mode ?? this.mode,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: errorMessage,
      fontSize: fontSize ?? this.fontSize,
      monospaceEnabled: monospaceEnabled ?? this.monospaceEnabled,
    );
  }
}

class EditorController extends StateNotifier<EditorState> {
  final FileRepositoryImpl _fileRepo;
  final SettingsRepository _settings;
  String _lastSavedContent = '';

  EditorController(this._fileRepo, this._settings) : super(const EditorState());

  Future<void> initialize() async {
    state = state.copyWith(isLoading: true);
    try {
      await _fileRepo.ensureWorkspaceReady();
      final settings = await _settings.loadSettings();
      state = state.copyWith(fontSize: settings.editorFontSize, monospaceEnabled: settings.monospaceEnabled);
      final lastOpened = await _settings.getLastOpenedFile();
      if (lastOpened != null) {
        try {
          final content = await _fileRepo.openFile(lastOpened);
          _lastSavedContent = content;
          state = state.copyWith(
            relativePath: lastOpened, content: content, isDirty: false, isUntitled: false, isLoading: false,
            fontSize: settings.editorFontSize, monospaceEnabled: settings.monospaceEnabled,
          );
          await _settings.addRecentFile(lastOpened);
          return;
        } catch (_) {}
      }
      _lastSavedContent = '';
      state = EditorState(
        content: '', isUntitled: true, isDirty: false, isLoading: false,
        fontSize: settings.editorFontSize, monospaceEnabled: settings.monospaceEnabled,
      );
    } catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  Future<void> newUntitledDocument() async {
    _lastSavedContent = '';
    state = EditorState(
      isUntitled: true, content: '', isDirty: false, isLoading: false,
      fontSize: state.fontSize, monospaceEnabled: state.monospaceEnabled,
    );
  }

  Future<void> openFile(String relativePath) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final content = await _fileRepo.openFile(relativePath);
      _lastSavedContent = content;
      state = EditorState(
        relativePath: relativePath, content: content, isDirty: false, isUntitled: false,
        fontSize: state.fontSize, monospaceEnabled: state.monospaceEnabled,
      );
      await _settings.addRecentFile(relativePath);
      await _settings.setLastOpenedFile(relativePath);
    } catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  void updateContent(String content) {
    state = state.copyWith(content: content, isDirty: content != _lastSavedContent);
  }

  Future<String?> save() async {
    try {
      if (state.isUntitled || state.relativePath == null) {
        final path = await _fileRepo.createFile(fileName: 'Untitled.md', content: state.content);
        _lastSavedContent = state.content;
        state = state.copyWith(relativePath: path, isDirty: false, isUntitled: false);
        await _settings.setLastOpenedFile(path);
        await _settings.addRecentFile(path);
        return path;
      } else {
        await _fileRepo.saveFile(relativePath: state.relativePath!, content: state.content);
        _lastSavedContent = state.content;
        state = state.copyWith(isDirty: false);
        await _settings.setLastOpenedFile(state.relativePath!);
        return state.relativePath;
      }
    } catch (e) {
      state = state.copyWith(errorMessage: e.toString());
      return null;
    }
  }

  Future<void> deleteCurrentFile() async {
    if (state.relativePath == null) return;
    try {
      await _fileRepo.moveToTrash(relativePath: state.relativePath!);
      await _settings.removeRecentFile(state.relativePath!);
      await _settings.setLastOpenedFile(null);
      await newUntitledDocument();
    } catch (e) {
      state = state.copyWith(errorMessage: e.toString());
    }
  }

  Future<void> renameCurrentFile(String newName) async {
    if (state.relativePath == null) return;
    try {
      await _fileRepo.rename(relativePath: state.relativePath!, newName: newName);
      final parts = state.relativePath!.split('/');
      parts[parts.length - 1] = newName;
      final newPath = parts.join('/');
      state = state.copyWith(relativePath: newPath);
      await _settings.setLastOpenedFile(newPath);
      await _settings.removeRecentFile(state.relativePath!);
      await _settings.addRecentFile(newPath);
    } catch (e) {
      state = state.copyWith(errorMessage: e.toString());
    }
  }

  void setFontSize(double size) {
    state = state.copyWith(fontSize: size);
  }

  void setMonospace(bool enabled) {
    state = state.copyWith(monospaceEnabled: enabled);
  }

  void toggleMode() {
    state = state.copyWith(mode: state.mode == EditorMode.preview ? EditorMode.source : EditorMode.preview);
  }

  void setMode(EditorMode mode) {
    state = state.copyWith(mode: mode);
  }
}

final fileRepoProvider = Provider<FileRepositoryImpl>((ref) {
  return FileRepositoryImpl();
});

final editorControllerProvider = StateNotifierProvider<EditorController, EditorState>((ref) {
  return EditorController(ref.read(fileRepoProvider), ref.read(settingsRepositoryProvider));
});

final fileListProvider = FutureProvider<List<DocFileNode>>((ref) async {
  final repo = ref.read(fileRepoProvider);
  await repo.ensureWorkspaceReady();
  return repo.listFiles();
});

final trashListProvider = FutureProvider<List<TrashEntry>>((ref) async {
  final repo = ref.read(fileRepoProvider);
  await repo.ensureWorkspaceReady();
  await repo.cleanupExpiredTrash(); // auto-clean expired entries
  return repo.listTrash();
});
