import 'package:sqflite/sqflite.dart';
import 'app_database.dart';

class SettingsDao {
  Future<String?> getValue(String key) async {
    final db = await AppDatabase.database;
    final results = await db.query('settings', where: 'key = ?', whereArgs: [key]);
    if (results.isEmpty) return null;
    return results.first['value'] as String;
  }

  Future<void> setValue(String key, String value) async {
    final db = await AppDatabase.database;
    await db.insert('settings', {
      'key': key,
      'value': value,
      'updated_at': DateTime.now().toIso8601String(),
    }, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<void> remove(String key) async {
    final db = await AppDatabase.database;
    await db.delete('settings', where: 'key = ?', whereArgs: [key]);
  }

  Future<Map<String, String>> getAll() async {
    final db = await AppDatabase.database;
    final results = await db.query('settings');
    return {for (final r in results) r['key'] as String: r['value'] as String};
  }
}
