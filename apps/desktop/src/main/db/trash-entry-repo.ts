import type Database from 'better-sqlite3';
import { getDb } from './sqlite.ts';

export interface TrashEntryRow {
  id: string;
  original_abs_path: string;
  trash_abs_path: string;
  root_abs_path: string;
  file_name: string;
  deleted_at: string;
  source_area: 'local' | 'workspace' | 'external';
  size: number;
  is_directory: number; // 0 or 1
}

export class TrashEntryRepo {
  private db: Database.Database;

  constructor(db?: Database.Database) {
    this.db = db ?? getDb();
  }

  insert(entry: TrashEntryRow): void {
    this.db.prepare(`
      INSERT INTO trash_entries
        (id, original_abs_path, trash_abs_path, root_abs_path, file_name,
         deleted_at, source_area, size, is_directory)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entry.id,
      entry.original_abs_path,
      entry.trash_abs_path,
      entry.root_abs_path,
      entry.file_name,
      entry.deleted_at,
      entry.source_area,
      entry.size,
      entry.is_directory,
    );
  }

  findById(id: string): TrashEntryRow | null {
    const row = this.db.prepare('SELECT * FROM trash_entries WHERE id = ?').get(id) as TrashEntryRow | undefined;
    return row ?? null;
  }

  findAll(args?: { rootPath?: string; sourceArea?: string }): TrashEntryRow[] {
    let sql = 'SELECT * FROM trash_entries';
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (args?.rootPath) {
      conditions.push('root_abs_path = ?');
      params.push(args.rootPath);
    }
    if (args?.sourceArea) {
      conditions.push('source_area = ?');
      params.push(args.sourceArea);
    }
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }
    sql += ' ORDER BY deleted_at DESC';

    return this.db.prepare(sql).all(...params) as TrashEntryRow[];
  }

  deleteById(id: string): void {
    this.db.prepare('DELETE FROM trash_entries WHERE id = ?').run(id);
  }

  deleteByRoot(rootPath: string): void {
    this.db.prepare('DELETE FROM trash_entries WHERE root_abs_path = ?').run(rootPath);
  }

  countAll(): number {
    const row = this.db.prepare('SELECT COUNT(*) as count FROM trash_entries').get() as { count: number };
    return row.count;
  }
}
