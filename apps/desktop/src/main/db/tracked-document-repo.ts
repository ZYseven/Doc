import type Database from 'better-sqlite3';
import { getDb } from './sqlite.ts';
import { normalizeSyncRelPath } from '../../renderer/lib/fileSyncStatus.ts';

export interface TrackedDocumentRow {
  sync_rel_path: string;
  sync_abs_path: string;
  workspace_abs_path: string;
  source_kind: 'workspace' | 'external';
  source_abs_path: string;
  last_sync_hash: string | null;
  last_source_hash: string | null;
  source_exists: number;
  last_compared_at: string | null;
  created_at: string;
  updated_at: string;
}

export class TrackedDocumentRepo {
  private db: Database.Database;

  constructor(db?: Database.Database) {
    this.db = db ?? getDb();
  }

  findBySyncRelPath(syncRelPath: string): TrackedDocumentRow | null {
    const normalized = normalizeSyncRelPath(syncRelPath);
    const row = this.db.prepare(
      'SELECT * FROM tracked_documents WHERE sync_rel_path = ?',
    ).get(normalized) as TrackedDocumentRow | undefined;
    return row ?? null;
  }

  upsert(row: {
    syncRelPath: string;
    syncAbsPath: string;
    workspaceAbsPath: string;
    sourceKind: 'workspace' | 'external';
    sourceAbsPath: string;
    sourceExists: boolean;
    createdAt: string;
    updatedAt: string;
  }): void {
    const normalized = normalizeSyncRelPath(row.syncRelPath);
    this.db.prepare(`
      INSERT INTO tracked_documents
        (sync_rel_path, sync_abs_path, workspace_abs_path, source_kind, source_abs_path,
         source_exists, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sync_rel_path) DO UPDATE SET
        sync_abs_path = excluded.sync_abs_path,
        workspace_abs_path = excluded.workspace_abs_path,
        source_kind = excluded.source_kind,
        source_abs_path = excluded.source_abs_path,
        source_exists = excluded.source_exists,
        updated_at = excluded.updated_at
    `).run(
      normalized, row.syncAbsPath, row.workspaceAbsPath,
      row.sourceKind, row.sourceAbsPath,
      row.sourceExists ? 1 : 0,
      row.createdAt, row.updatedAt,
    );
  }

  updateSourceBinding(
    syncRelPath: string,
    sourceKind: 'workspace' | 'external',
    sourceAbsPath: string,
    sourceExists: boolean,
    updatedAt: string,
  ): void {
    const normalized = normalizeSyncRelPath(syncRelPath);
    this.db.prepare(`
      UPDATE tracked_documents
      SET source_kind = ?, source_abs_path = ?, source_exists = ?,
          last_sync_hash = NULL, last_source_hash = NULL, last_compared_at = NULL,
          updated_at = ?
      WHERE sync_rel_path = ?
    `).run(sourceKind, sourceAbsPath, sourceExists ? 1 : 0, updatedAt, normalized);
  }

  updatePaths(
    syncRelPath: string,
    syncAbsPath: string,
    workspaceAbsPath: string,
    sourceAbsPath: string,
    updatedAt: string,
  ): void {
    const normalized = normalizeSyncRelPath(syncRelPath);
    this.db.prepare(`
      UPDATE tracked_documents
      SET sync_abs_path = ?, workspace_abs_path = ?, source_abs_path = ?,
          updated_at = ?
      WHERE sync_rel_path = ?
    `).run(syncAbsPath, workspaceAbsPath, sourceAbsPath, updatedAt, normalized);
  }

  updateStatusFields(
    syncRelPath: string,
    lastSyncHash: string | null,
    lastSourceHash: string | null,
    sourceExists: boolean,
    lastComparedAt: string,
    updatedAt: string,
  ): void {
    const normalized = normalizeSyncRelPath(syncRelPath);
    this.db.prepare(`
      UPDATE tracked_documents
      SET last_sync_hash = ?, last_source_hash = ?, source_exists = ?,
          last_compared_at = ?, updated_at = ?
      WHERE sync_rel_path = ?
    `).run(lastSyncHash, lastSourceHash, sourceExists ? 1 : 0, lastComparedAt, updatedAt, normalized);
  }

  all(): TrackedDocumentRow[] {
    return this.db.prepare('SELECT * FROM tracked_documents').all() as TrackedDocumentRow[];
  }
}
