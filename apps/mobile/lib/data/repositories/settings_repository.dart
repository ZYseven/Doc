import '../db/settings_dao.dart';
import '../db/recent_files_dao.dart';
import '../local/secure_storage_service.dart';
import '../../theme/theme_controller.dart';

class AppSettings {
  final AppThemeMode themeMode;
  final int accentColorIndex;
  final double editorFontSize;
  final bool monospaceEnabled;
  final String? gitRemoteUrl;
  final bool hasGitToken;
  final bool debugModeEnabled;

  const AppSettings({
    this.themeMode = AppThemeMode.system,
    this.accentColorIndex = 0,
    this.editorFontSize = 16,
    this.monospaceEnabled = false,
    this.gitRemoteUrl,
    this.hasGitToken = false,
    this.debugModeEnabled = false,
  });

  AppSettings copyWith({
    AppThemeMode? themeMode,
    int? accentColorIndex,
    double? editorFontSize,
    bool? monospaceEnabled,
    String? gitRemoteUrl,
    bool? hasGitToken,
    bool? debugModeEnabled,
  }) {
    return AppSettings(
      themeMode: themeMode ?? this.themeMode,
      accentColorIndex: accentColorIndex ?? this.accentColorIndex,
      editorFontSize: editorFontSize ?? this.editorFontSize,
      monospaceEnabled: monospaceEnabled ?? this.monospaceEnabled,
      gitRemoteUrl: gitRemoteUrl ?? this.gitRemoteUrl,
      hasGitToken: hasGitToken ?? this.hasGitToken,
      debugModeEnabled: debugModeEnabled ?? this.debugModeEnabled,
    );
  }
}

class SettingsRepository {
  final SettingsDao _settingsDao;
  final RecentFilesDao _recentFilesDao;
  final SecureStorageService _secureStorage;

  SettingsRepository(this._settingsDao, this._recentFilesDao, this._secureStorage);

  Future<AppSettings> loadSettings() async {
    final token = await _secureStorage.getGitToken();
    return AppSettings(
      themeMode: _parseMode(await _settingsDao.getValue('theme_mode') ?? 'system'),
      accentColorIndex: int.tryParse(await _settingsDao.getValue('accent_color_index') ?? '0') ?? 0,
      editorFontSize: double.tryParse(await _settingsDao.getValue('editor_font_size') ?? '16') ?? 16,
      monospaceEnabled: (await _settingsDao.getValue('editor_monospace_enabled')) == 'true',
      gitRemoteUrl: await _settingsDao.getValue('git_remote_url'),
      hasGitToken: token != null && token.isNotEmpty,
      debugModeEnabled: (await _settingsDao.getValue('debug_mode_enabled')) == 'true',
    );
  }

  Future<void> setThemeMode(AppThemeMode mode) async {
    await _settingsDao.setValue('theme_mode', mode.name);
  }

  Future<void> setAccentColorIndex(int index) async {
    await _settingsDao.setValue('accent_color_index', index.toString());
  }

  Future<void> setEditorFontSize(double size) async {
    await _settingsDao.setValue('editor_font_size', size.toString());
  }

  Future<void> setMonospaceEnabled(bool enabled) async {
    await _settingsDao.setValue('editor_monospace_enabled', enabled.toString());
  }

  Future<void> setGitRemoteUrl(String url) async {
    await _settingsDao.setValue('git_remote_url', url);
  }

  Future<String?> getGitRemoteUrl() async {
    return await _settingsDao.getValue('git_remote_url');
  }

  Future<void> setDebugModeEnabled(bool enabled) async {
    await _settingsDao.setValue('debug_mode_enabled', enabled.toString());
  }

  Future<bool> getDebugModeEnabled() async {
    return (await _settingsDao.getValue('debug_mode_enabled')) == 'true';
  }

  Future<void> setLastOpenedFile(String? path) async {
    if (path == null) {
      await _settingsDao.remove('last_opened_file');
    } else {
      await _settingsDao.setValue('last_opened_file', path);
    }
  }

  Future<String?> getLastOpenedFile() async {
    return await _settingsDao.getValue('last_opened_file');
  }

  Future<void> addRecentFile(String path) async {
    final name = path.split('/').last;
    await _recentFilesDao.add(path, name);
  }

  Future<List<String>> getRecentFiles() async {
    final rows = await _recentFilesDao.getAll();
    return rows.map((r) => r['relative_path'] as String).toList();
  }

  Future<void> removeRecentFile(String path) async {
    await _recentFilesDao.remove(path);
  }

  Future<void> clearRecentFiles() async {
    await _recentFilesDao.clear();
  }

  Future<void> saveGitToken(String token) async {
    await _secureStorage.saveGitToken(token);
  }

  Future<String?> getGitToken() async {
    return await _secureStorage.getGitToken();
  }

  Future<void> clearGitToken() async {
    await _secureStorage.clearGitToken();
  }

  Future<bool> get hasGitToken async {
    final token = await _secureStorage.getGitToken();
    return token != null && token.isNotEmpty;
  }

  AppThemeMode _parseMode(String s) {
    switch (s) {
      case 'dark': return AppThemeMode.dark;
      case 'light': return AppThemeMode.light;
      default: return AppThemeMode.system;
    }
  }
}
