import 'dart:convert';
import 'dart:io';
import 'package:shared_preferences/shared_preferences.dart';
import '../db/settings_dao.dart';
import '../db/recent_files_dao.dart';
import '../db/trash_dao.dart';

class MigrationService {
  final SettingsDao _settingsDao;
  final RecentFilesDao _recentFilesDao;
  final TrashDao _trashDao;
  final List<String> _log = [];

  MigrationService(this._settingsDao, this._recentFilesDao, this._trashDao);

  List<String> get log => List.unmodifiable(_log);

  Future<void> runAllMigrations() async {
    _log.clear();
    await _migrateSharedPreferences();
    await _migrateTrashManifest();
  }

  Future<void> _migrateSharedPreferences() async {
    final done = await _settingsDao.getValue('migration.shared_prefs.v1');
    if (done == 'done') {
      _log.add('SharedPreferences migration already done, skipping');
      return;
    }

    _log.add('Starting SharedPreferences migration...');
    final prefs = await SharedPreferences.getInstance();

    final keys = ['theme_mode', 'accent_color_index', 'editor_font_size', 'editor_monospace_enabled', 'git_remote_url', 'last_opened_file', 'debug_mode_enabled'];
    for (final key in keys) {
      final existing = await _settingsDao.getValue(key);
      if (existing != null) {
        _log.add('  SQLite already has $key, skipping');
        continue;
      }
      dynamic value;
      if (key == 'editor_font_size') {
        value = prefs.getDouble(key);
      } else if (key == 'editor_monospace_enabled' || key == 'debug_mode_enabled') {
        value = prefs.getBool(key);
      } else {
        value = prefs.getString(key);
      }
      if (value != null) {
        await _settingsDao.setValue(key, value.toString());
        _log.add('  Migrated $key = $value');
      }
    }

    final recentPaths = prefs.getStringList('recent_files');
    if (recentPaths != null && recentPaths.isNotEmpty) {
      for (final path in recentPaths.take(10)) {
        final name = path.split('/').last;
        await _recentFilesDao.add(path, name);
      }
      _log.add('  Migrated ${recentPaths.length} recent files');
    }

    await _settingsDao.setValue('migration.shared_prefs.v1', 'done');
    _log.add('SharedPreferences migration completed');
  }

  Future<void> _migrateTrashManifest() async {
    final done = await _settingsDao.getValue('migration.trash_manifest.v1');
    if (done == 'done') {
      _log.add('Trash manifest migration already done, skipping');
      return;
    }

    _log.add('Starting trash manifest migration...');
    final appDir = await _getAppDataDir();
    final manifestPath = '$appDir/doc/trash/manifest.json';
    final manifestFile = File(manifestPath);

    if (!await manifestFile.exists()) {
      _log.add('  manifest.json not found, skipping');
      await _settingsDao.setValue('migration.trash_manifest.v1', 'done');
      return;
    }

    try {
      final content = await manifestFile.readAsString();
      final list = jsonDecode(content) as List;
      var migrated = 0;
      var skipped = 0;

      for (final item in list) {
        final map = item as Map<String, dynamic>;
        final id = map['id'] as String;
        final existing = await _trashDao.getById(id);
        if (existing != null) {
          skipped++;
          continue;
        }

        final trashRelPath = map['trashRelativePath'] as String;
        final trashFullPath = '$appDir/doc/trash/$trashRelPath';
        final fileExists = await File(trashFullPath).exists() || await Directory(trashFullPath).exists();

        if (!fileExists) {
          _log.add('  Skipping $id: physical file not found');
          skipped++;
          continue;
        }

        await _trashDao.insert({
          'id': id,
          'original_relative_path': map['originalRelativePath'],
          'trash_relative_path': trashRelPath,
          'file_name': map['fileName'],
          'deleted_at': map['deletedAt'],
          'size': map['size'] ?? 0,
          'is_directory': map['isDirectory'] == true ? 1 : 0,
        });
        migrated++;
      }

      await _settingsDao.setValue('migration.trash_manifest.v1', 'done');

      final migratedPath = '$manifestPath.migrated';
      await manifestFile.rename(migratedPath);

      _log.add('Trash manifest migration completed: $migrated migrated, $skipped skipped');
    } catch (e) {
      _log.add('Trash manifest migration error: $e');
    }
  }

  Future<String> _getAppDataDir() async {
    final home = Platform.environment['HOME'] ?? Platform.environment['USERPROFILE'] ?? '';
    if (Platform.isAndroid) {
      return '/data/data/com.example.doc_mobile';
    }
    return '$home/.doc_mobile';
  }
}
