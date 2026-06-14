import 'package:sqflite/sqflite.dart';
import 'app_database.dart';

class SyncStateDao {
  Future<void> upsert(Map<String, dynamic> state) async {
    final db = await AppDatabase.database;
    state['updated_at'] = DateTime.now().toIso8601String();
    await db.insert('sync_state', state, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<Map<String, dynamic>?> get() async {
    final db = await AppDatabase.database;
    final results = await db.query('sync_state', limit: 1);
    if (results.isEmpty) return null;
    return results.first;
  }
}
