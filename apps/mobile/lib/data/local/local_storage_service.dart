import 'package:shared_preferences/shared_preferences.dart';

class LocalStorageService {
  static const _keyLastOpened = 'last_opened_file';
  static const _keyRecentFiles = 'recent_files';
  static const _maxRecent = 10;

  Future<void> setLastOpenedFile(String relativePath) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_keyLastOpened, relativePath);
  }

  Future<String?> getLastOpenedFile() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_keyLastOpened);
  }

  Future<void> clearLastOpenedFile() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_keyLastOpened);
  }

  Future<void> addRecentFile(String relativePath) async {
    final prefs = await SharedPreferences.getInstance();
    final list = prefs.getStringList(_keyRecentFiles) ?? [];
    list.remove(relativePath);
    list.insert(0, relativePath);
    if (list.length > _maxRecent) {
      list.removeRange(_maxRecent, list.length);
    }
    await prefs.setStringList(_keyRecentFiles, list);
  }

  Future<List<String>> getRecentFiles() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getStringList(_keyRecentFiles) ?? [];
  }

  Future<void> removeRecentFile(String relativePath) async {
    final prefs = await SharedPreferences.getInstance();
    final list = prefs.getStringList(_keyRecentFiles) ?? [];
    list.remove(relativePath);
    await prefs.setStringList(_keyRecentFiles, list);
  }

  Future<void> clearRecentFiles() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_keyRecentFiles);
  }
}
