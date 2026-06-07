import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db;
}

export function initDb(dbPath: string): Database.Database {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  db = new Database(dbPath);

  // Performance and safety pragmas
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  runMigrations(db);
  return db;
}

function runMigrations(database: Database.Database): void {
  // Create migrations table if not exists
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const migrations: Array<{ version: number; sql: string }> = [
    {
      version: 1,
      sql: `
        CREATE TABLE IF NOT EXISTS tracked_documents (
          sync_rel_path TEXT PRIMARY KEY,
          sync_abs_path TEXT NOT NULL,
          workspace_abs_path TEXT NOT NULL,
          source_kind TEXT NOT NULL CHECK(source_kind IN ('workspace', 'external')),
          source_abs_path TEXT NOT NULL,
          last_sync_hash TEXT,
          last_source_hash TEXT,
          source_exists INTEGER NOT NULL DEFAULT 1,
          last_compared_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
  ];

  for (const migration of migrations) {
    const applied = database.prepare(
      'SELECT version FROM schema_migrations WHERE version = ?',
    ).get(migration.version);

    if (!applied) {
      database.exec(migration.sql);
      database.prepare(
        'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
      ).run(migration.version, new Date().toISOString());
      console.log(`[db] Migration ${migration.version} applied`);
    }
  }
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
