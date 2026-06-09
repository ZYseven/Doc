import path from 'node:path';
import fs from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import crypto from 'node:crypto';
import { computeFileSyncStatus, normalizeSyncRelPath } from '../renderer/lib/fileSyncStatus.ts';
import type { TrackedDocumentRepo, TrackedDocumentRow } from './db/tracked-document-repo';

type SourceKind = 'workspace' | 'external';

interface TrackedRecord {
  syncRelPath: string;
  syncAbsPath: string;
  workspaceAbsPath: string;
  sourceKind: SourceKind;
  sourceAbsPath: string;
  lastSyncHash: string | null;
  lastSourceHash: string | null;
  sourceExists: boolean;
  createdAt: string;
  updatedAt: string;
  lastComparedAt: string | null;
}

function rowToRecord(row: TrackedDocumentRow): TrackedRecord {
  return {
    syncRelPath: row.sync_rel_path,
    syncAbsPath: row.sync_abs_path,
    workspaceAbsPath: row.workspace_abs_path,
    sourceKind: row.source_kind,
    sourceAbsPath: row.source_abs_path,
    lastSyncHash: row.last_sync_hash,
    lastSourceHash: row.last_source_hash,
    sourceExists: row.source_exists === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastComparedAt: row.last_compared_at,
  };
}

export class DocumentBindingService {
  private paths: { syncRoot: string; workspaceRoot: string };
  private repo: TrackedDocumentRepo;

  constructor(paths: { syncRoot: string; workspaceRoot: string }, repo: TrackedDocumentRepo) {
    this.paths = paths;
    this.repo = repo;
  }

  setPaths(paths: { syncRoot: string; workspaceRoot: string }) {
    const changed = this.paths.syncRoot !== paths.syncRoot || this.paths.workspaceRoot !== paths.workspaceRoot;
    this.paths = paths;
    if (changed) {
      this.rebuildAbsolutePaths();
    }
  }

  private rebuildAbsolutePaths(): void {
    const all = this.repo.all();
    const now = new Date().toISOString();
    for (const row of all) {
      const syncAbsPath = this.syncAbsPath(row.sync_rel_path);
      const workspaceAbsPath = this.workspaceAbsPath(row.sync_rel_path);
      let sourceAbsPath = row.source_abs_path;
      if (row.source_kind === 'workspace') {
        sourceAbsPath = workspaceAbsPath;
      }
      this.repo.updatePaths(row.sync_rel_path, syncAbsPath, workspaceAbsPath, sourceAbsPath, now);
    }
  }

  private syncAbsPath(syncRelPath: string) {
    return path.join(this.paths.syncRoot, normalizeSyncRelPath(syncRelPath));
  }

  private workspaceAbsPath(syncRelPath: string) {
    return path.join(this.paths.workspaceRoot, normalizeSyncRelPath(syncRelPath));
  }

  private async hashFile(filePath: string): Promise<string | null> {
    try {
      const content = await fs.readFile(filePath);
      return crypto.createHash('md5').update(content).digest('hex');
    } catch {
      return null;
    }
  }

  async bindExternalSource(input: { syncRelPath: string; sourceAbsPath: string }) {
    const now = new Date().toISOString();
    const record: TrackedRecord = {
      syncRelPath: normalizeSyncRelPath(input.syncRelPath),
      syncAbsPath: this.syncAbsPath(input.syncRelPath),
      workspaceAbsPath: this.workspaceAbsPath(input.syncRelPath),
      sourceKind: 'external',
      sourceAbsPath: input.sourceAbsPath,
      lastSyncHash: null,
      lastSourceHash: null,
      sourceExists: true,
      createdAt: now,
      updatedAt: now,
      lastComparedAt: null,
    };
    this.repo.upsert({
      syncRelPath: record.syncRelPath,
      syncAbsPath: record.syncAbsPath,
      workspaceAbsPath: record.workspaceAbsPath,
      sourceKind: record.sourceKind,
      sourceAbsPath: record.sourceAbsPath,
      sourceExists: record.sourceExists,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
    return record;
  }

  async openSyncDocument(syncRelPath: string) {
    const normalized = normalizeSyncRelPath(syncRelPath);
    const row = this.repo.findBySyncRelPath(normalized);
    const existing = row ? rowToRecord(row) : null;

    if (existing?.sourceKind === 'external') {
      try {
        await fs.access(existing.sourceAbsPath);
        return existing;
      } catch {
        // external source lost, fall through to workspace
      }
    }
    // Existing workspace binding with a valid workspace file — return as-is
    if (existing?.sourceKind === 'workspace') {
      try {
        await fs.access(existing.sourceAbsPath);
        return existing;
      } catch {
        // workspace file lost — fall through to re-create
      }
    }
    const syncAbsPath = this.syncAbsPath(normalized);
    const workspaceAbsPath = this.workspaceAbsPath(normalized);
    await fs.mkdir(path.dirname(workspaceAbsPath), { recursive: true });
    await fs.copyFile(syncAbsPath, workspaceAbsPath);
    const now = new Date().toISOString();
    const record: TrackedRecord = {
      syncRelPath: normalized,
      syncAbsPath,
      workspaceAbsPath,
      sourceKind: 'workspace',
      sourceAbsPath: workspaceAbsPath,
      lastSyncHash: null,
      lastSourceHash: null,
      sourceExists: true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      lastComparedAt: null,
    };
    this.repo.upsert({
      syncRelPath: record.syncRelPath,
      syncAbsPath: record.syncAbsPath,
      workspaceAbsPath: record.workspaceAbsPath,
      sourceKind: record.sourceKind,
      sourceAbsPath: record.sourceAbsPath,
      sourceExists: record.sourceExists,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
    return record;
  }

  async refreshTrackedStatus(syncRelPath: string) {
    const normalized = normalizeSyncRelPath(syncRelPath);
    const row = this.repo.findBySyncRelPath(normalized);
    if (!row) throw new Error(`TRACKED_DOCUMENT_NOT_FOUND: ${syncRelPath}`);
    const record = rowToRecord(row);

    const [syncHash, sourceHash] = await Promise.all([
      this.hashFile(record.syncAbsPath),
      this.hashFile(record.sourceAbsPath),
    ]);
    const sourceExists = sourceHash !== null;
    const contentStatus = computeFileSyncStatus({
      hasSyncBaseline: syncHash !== null,
      sourceKind: record.sourceKind,
      sourceExists,
      baselineHash: syncHash,
      sourceHash,
    });
    const now = new Date().toISOString();
    this.repo.updateStatusFields(
      normalized, syncHash, sourceHash, sourceExists, now, now,
    );
    return { ...record, lastSyncHash: syncHash, lastSourceHash: sourceHash, sourceExists, lastComparedAt: now, updatedAt: now, contentStatus };
  }

  /** Rebind a tracked document to a different external source */
  async rebindExternal(input: { syncRelPath: string; sourceAbsPath: string }) {
    const normalized = normalizeSyncRelPath(input.syncRelPath);
    const row = this.repo.findBySyncRelPath(normalized);
    if (row) {
      const now = new Date().toISOString();
      this.repo.updateSourceBinding(normalized, 'external', input.sourceAbsPath, true, now);
      return rowToRecord({ ...row, source_kind: 'external', source_abs_path: input.sourceAbsPath, source_exists: 1, updated_at: now });
    }
    return this.bindExternalSource(input);
  }

  /** Switch a tracked document back to workspace source */
  async switchToWorkspace(syncRelPath: string) {
    const normalized = normalizeSyncRelPath(syncRelPath);
    const row = this.repo.findBySyncRelPath(normalized);
    if (!row) throw new Error(`TRACKED_DOCUMENT_NOT_FOUND: ${syncRelPath}`);
    const now = new Date().toISOString();
    const workspacePath = this.workspaceAbsPath(normalized);
    this.repo.updateSourceBinding(normalized, 'workspace', workspacePath, true, now);
    return rowToRecord({ ...row, source_kind: 'workspace', source_abs_path: workspacePath, source_exists: 1, updated_at: now });
  }

  /**
   * Create a new workspace document backed by a sync binding.
   * The file is created ONLY in the workspace directory — NOT in the sync repo.
   * The sync repo file will be created later when writeTrackedSourceToBaseline is called.
   *
   * Auto-numbers the syncRelPath if the workspace or sync-repo path already exists.
   */
  async createWorkspaceDocument(args: {
    parentSyncRelDir: string;
    fileName: string;
    content?: string;
  }): Promise<TrackedRecord> {
    const normalizedParent = normalizeSyncRelPath(args.parentSyncRelDir);
    const candidateRelPath = normalizedParent
      ? `${normalizedParent}/${args.fileName}`
      : args.fileName;

    // Generate a unique syncRelPath by checking BOTH workspace and sync-repo for collisions
    const candidateAbsPath = path.join(this.paths.workspaceRoot, candidateRelPath);
    const finalAbsPath = await this.generateUniqueWorkspacePath(
      candidateAbsPath,
      path.join(this.paths.syncRoot, candidateRelPath),
    );

    // Extract the final syncRelPath from the final workspace absolute path
    const finalSyncRelPath = path
      .relative(this.paths.workspaceRoot, finalAbsPath)
      .replace(/\\/g, '/');

    const syncAbsPath = path.join(this.paths.syncRoot, finalSyncRelPath);
    const content = args.content ?? '';

    // Create the file in workspace (ensure parent dirs exist)
    await fs.mkdir(path.dirname(finalAbsPath), { recursive: true });
    await fs.writeFile(finalAbsPath, content, { encoding: 'utf-8' });

    const now = new Date().toISOString();
    const record: TrackedRecord = {
      syncRelPath: finalSyncRelPath,
      syncAbsPath,
      workspaceAbsPath: finalAbsPath,
      sourceKind: 'workspace',
      sourceAbsPath: finalAbsPath,
      lastSyncHash: null,
      lastSourceHash: null,
      sourceExists: true,
      createdAt: now,
      updatedAt: now,
      lastComparedAt: null,
    };

    this.repo.upsert({
      syncRelPath: record.syncRelPath,
      syncAbsPath: record.syncAbsPath,
      workspaceAbsPath: record.workspaceAbsPath,
      sourceKind: record.sourceKind,
      sourceAbsPath: record.sourceAbsPath,
      sourceExists: record.sourceExists,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });

    return record;
  }

  /**
   * Generate a unique workspace path. Checks both the workspace path and its
   * corresponding sync-repo path for collisions.
   * Uses the same auto-numbering convention: test.md → test (1).md
   */
  private async generateUniqueWorkspacePath(
    workspacePath: string,
    syncPath: string,
    maxAttempts: number = 100,
  ): Promise<string> {
    const dir = path.dirname(workspacePath);
    const base = path.basename(workspacePath);
    const syncDir = path.dirname(syncPath);

    // Split extension on last dot
    const lastDotIndex = base.lastIndexOf('.');
    let stem: string;
    let ext: string;
    if (lastDotIndex > 0 && lastDotIndex < base.length - 1) {
      stem = base.substring(0, lastDotIndex);
      ext = base.substring(lastDotIndex);
    } else {
      stem = base;
      ext = '';
    }

    for (let i = 0; i < maxAttempts; i++) {
      const candidateName = i === 0 ? base : `${stem} (${i})${ext}`;
      const candidateWorkspace = path.join(dir, candidateName);
      const candidateSync = path.join(syncDir, candidateName);

      const [wsExists, syncExists] = await Promise.all([
        this.pathExists(candidateWorkspace),
        this.pathExists(candidateSync),
      ]);

      if (!wsExists && !syncExists) {
        return candidateWorkspace;
      }
    }

    throw new Error(
      `Unable to generate unique workspace path for ${workspacePath} after ${maxAttempts} attempts`,
    );
  }

  /** Check if a path exists (file or directory). */
  private async pathExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath, fsConstants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  /** Write the current tracked source content to the sync baseline file. */
  async writeTrackedSourceToBaseline(syncRelPath: string) {
    const normalized = normalizeSyncRelPath(syncRelPath);
    const row = this.repo.findBySyncRelPath(normalized);
    if (!row) throw new Error(`TRACKED_DOCUMENT_NOT_FOUND: ${syncRelPath}`);
    const record = rowToRecord(row);
    await fs.mkdir(path.dirname(record.syncAbsPath), { recursive: true });
    await fs.copyFile(record.sourceAbsPath, record.syncAbsPath);
    this.repo.updateSourceBinding(
      normalized, record.sourceKind, record.sourceAbsPath, record.sourceExists,
      new Date().toISOString(),
    );
  }

  /**
   * Mark a tracked document's source as lost (e.g. trashed/deleted).
   * Updates the binding row to set source_exists = false without deleting it.
   * No-op if the syncRelPath is not tracked.
   */
  async markSourceLost(syncRelPath: string): Promise<void> {
    const normalized = normalizeSyncRelPath(syncRelPath);
    const row = this.repo.findBySyncRelPath(normalized);
    if (!row) return; // Not tracked, nothing to mark
    const now = new Date().toISOString();
    this.repo.updateSourceBinding(normalized, row.source_kind, row.source_abs_path, false, now);
  }
}
