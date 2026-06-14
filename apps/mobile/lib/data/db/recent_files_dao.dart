import 'package:sqflite/sqflite.dart';
import 'app_database.dart';

class RecentFilesDao {
  Future<void> add(String relativePath, String fileName) async {
    final db = await AppDatabase.database;
    await db.insert('recent_files', {
      'relative_path': relativePath,
      'file_name': fileName,
      'last_opened_at': DateTime.now().toIso8601String(),
    }, conflictAlgorithm: ConflictAlgorithm.replace);
    final count = Sqflite.firstIntValue(await db.rawQuery('SELECT COUNT(*) FROM recent_files')) ?? 0;
    if (count > 10) {
      await db.rawDelete('''
        DELETE FROM recent_files WHERE relative_path NOT IN (
          SELECT relative_path FROM recent_files ORDER BY last_opened_at DESC LIMIT 10
        )
      ''');
    }
  }

  Future<List<Map<String, dynamic>>> getAll() async {
    final db = await AppDatabase.database;
    return await db.query('recent_files', orderBy: 'last_opened_at DESC');
  }

  Future<void> remove(String relativePath) async {
    final db = await AppDatabase.database;
    await db.delete('recent_files', where: 'relative_path = ?', whereArgs: [relativePath]);
  }

  Future<void> clear() async {
    final db = await AppDatabase.database;
    await db.delete('recent_files');
  }
}
