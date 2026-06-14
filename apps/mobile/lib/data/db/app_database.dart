import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart' as p;

class AppDatabase {
  static Database? _db;

  static Future<Database> get database async {
    if (_db != null) return _db!;
    _db = await _initDB();
    return _db!;
  }

  static Future<Database> _initDB() async {
    final dbPath = await getDatabasesPath();
    final path = p.join(dbPath, 'doc_mobile.sqlite');
    return await openDatabase(
      path,
      version: 1,
      onCreate: _onCreate,
    );
  }

  static Future<void> _onCreate(Database db, int version) async {
    await db.execute('''
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE file_index (
        id TEXT PRIMARY KEY,
        relative_path TEXT NOT NULL UNIQUE,
        file_name TEXT NOT NULL,
        extension TEXT NOT NULL,
        size INTEGER NOT NULL DEFAULT 0,
        modified_at TEXT NOT NULL,
        content_hash TEXT,
        is_directory INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE recent_files (
        relative_path TEXT PRIMARY KEY,
        file_name TEXT NOT NULL,
        last_opened_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE sync_state (
        id TEXT PRIMARY KEY,
        remote_url TEXT,
        branch TEXT,
        status TEXT NOT NULL DEFAULT 'notConfigured',
        last_sync_at TEXT,
        last_commit_hash TEXT,
        ahead INTEGER NOT NULL DEFAULT 0,
        behind INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        updated_at TEXT NOT NULL
      )
    ''');

    await db.execute('''
      CREATE TABLE trash_entries (
        id TEXT PRIMARY KEY,
        original_relative_path TEXT NOT NULL,
        trash_relative_path TEXT NOT NULL,
        file_name TEXT NOT NULL,
        deleted_at TEXT NOT NULL,
        size INTEGER NOT NULL DEFAULT 0,
        is_directory INTEGER NOT NULL DEFAULT 0
      )
    ''');
  }

  static Future<void> close() async {
    final db = _db;
    if (db != null) {
      await db.close();
      _db = null;
    }
  }
}
