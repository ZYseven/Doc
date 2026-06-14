import 'package:sqflite/sqflite.dart';
import 'app_database.dart';

class TrashDao {
  Future<void> insert(Map<String, dynamic> entry) async {
    final db = await AppDatabase.database;
    await db.insert('trash_entries', entry, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<List<Map<String, dynamic>>> getAll() async {
    final db = await AppDatabase.database;
    return await db.query('trash_entries', orderBy: 'deleted_at DESC');
  }

  Future<List<Map<String, dynamic>>> getExpiredBefore(String isoDate) async {
    final db = await AppDatabase.database;
    return await db.query('trash_entries', where: 'deleted_at < ?', whereArgs: [isoDate]);
  }

  Future<void> delete(String id) async {
    final db = await AppDatabase.database;
    await db.delete('trash_entries', where: 'id = ?', whereArgs: [id]);
  }

  Future<void> clear() async {
    final db = await AppDatabase.database;
    await db.delete('trash_entries');
  }

  Future<int> count() async {
    final db = await AppDatabase.database;
    return Sqflite.firstIntValue(await db.rawQuery('SELECT COUNT(*) FROM trash_entries')) ?? 0;
  }

  Future<Map<String, dynamic>?> getById(String id) async {
    final db = await AppDatabase.database;
    final results = await db.query('trash_entries', where: 'id = ?', whereArgs: [id], limit: 1);
    if (results.isEmpty) return null;
    return results.first;
  }
}
