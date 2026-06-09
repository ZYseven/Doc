import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import Database from 'better-sqlite3';
import { TrashEntryRepo, TrashEntryRow } from './db/trash-entry-repo';
import { generateUniquePath } from './file-service';

export interface TrashEntry {
  id: string;
  originalAbsPath: string;
  trashAbsPath: string;
  rootAbsPath: string;
  fileName: string;
  deletedAt: string;
  sourceArea: 'local' | 'workspace' | 'external';
  size: number;
  isDirectory: boolean;
}

const VALID_SOURCE_AREAS: ReadonlySet<string> = new Set(['local', 'workspace', 'external']);

export function rowToEntry(row: TrashEntryRow): TrashEntry {
  return {
    id: row.id,
    originalAbsPath: row.original_abs_path,
    trashAbsPath: row.trash_abs_path,
    rootAbsPath: row.root_abs_path,
    fileName: row.file_name,
    deletedAt: row.deleted_at,
    sourceArea: row.source_area,
    size: row.size,
    isDirectory: row.is_directory === 1,
  };
}

function entryToRow(entry: TrashEntry): TrashEntryRow {
  return {
    id: entry.id,
    original_abs_path: entry.originalAbsPath,
    trash_abs_path: entry.trashAbsPath,
    root_abs_path: entry.rootAbsPath,
    file_name: entry.fileName,
    deleted_at: entry.deletedAt,
    source_area: entry.sourceArea,
    size: entry.size,
    is_directory: entry.isDirectory ? 1 : 0,
  };
}

/** Recursively copy a directory (sync). Used as EXDEV fallback. */
function copyDirSync(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export class TrashService {
  private repo: TrashEntryRepo;

  constructor(private db: Database.Database) {
    this.repo = new TrashEntryRepo(db);
  }

  async moveToTrash(args: {
    targetPath: string;
    rootPath: string;
    sourceArea: string;
  }): Promise<TrashEntry> {
    // 1. Validate sourceArea
    if (!VALID_SOURCE_AREAS.has(args.sourceArea)) {
      throw new Error(
        `INVALID_SOURCE_AREA: "${args.sourceArea}". Must be one of: local, workspace, external`,
      );
    }
    const sourceArea = args.sourceArea as 'local' | 'workspace' | 'external';

    // 2. Resolve paths
    const resolved = path.resolve(args.targetPath);
    const rootResolved = path.resolve(args.rootPath);

    // 3. Target must exist
    if (!fs.existsSync(resolved)) {
      throw new Error(`FILE_NOT_FOUND: ${resolved}`);
    }

    // 4. Safety: never trash .git
    const normalized = path.normalize(resolved);
    if (
      normalized.endsWith('.git') ||
      normalized.includes(`${path.sep}.git${path.sep}`) ||
      normalized.endsWith(`${path.sep}.git`)
    ) {
      throw new Error('PROTECTED_PATH: cannot delete .git');
    }

    // 5. Don't allow trashing the root directory itself
    if (normalized === rootResolved) {
      throw new Error('PROTECTED_PATH: cannot delete root directory');
    }

    // 6. Path traversal check: target must be under rootPath
    if (!normalized.startsWith(rootResolved + path.sep)) {
      throw new Error('INVALID_PATH: targetPath must be under rootPath');
    }

    // 7. Reject if target is already inside .doc-trash
    if (normalized.includes('.doc-trash')) {
      throw new Error('PROTECTED_PATH: cannot trash files already in .doc-trash');
    }

    // 8. Determine file/directory and size
    const stat = fs.statSync(resolved);
    const isDir = stat.isDirectory();
    const fileSize = isDir ? 0 : stat.size;

    // 9. Compute trash destination: <rootPath>/.doc-trash/<YYYY-MM-DD>/<filename>
    const baseName = path.basename(resolved);
    const today = new Date().toISOString().substring(0, 10);
    const trashDir = path.join(rootResolved, '.doc-trash', today);
    if (!fs.existsSync(trashDir)) {
      fs.mkdirSync(trashDir, { recursive: true });
    }
    let trashPath = path.join(trashDir, baseName);

    // 10. Auto-number collisions via generateUniquePath
    trashPath = await generateUniquePath(trashPath, { isDirectory: isDir });

    // 11. Move the file (with EXDEV cross-volume fallback)
    try {
      fs.renameSync(resolved, trashPath);
    } catch (err: any) {
      if (err.code === 'EXDEV') {
        // Cross-volume: copy then delete
        if (isDir) {
          copyDirSync(resolved, trashPath);
          fs.rmSync(resolved, { recursive: true, force: true });
        } else {
          fs.copyFileSync(resolved, trashPath);
          fs.unlinkSync(resolved);
        }
      } else {
        throw err;
      }
    }

    // 12. Build the entry
    const now = new Date().toISOString();
    const entry: TrashEntry = {
      id: crypto.randomUUID(),
      originalAbsPath: resolved,
      trashAbsPath: trashPath,
      rootAbsPath: rootResolved,
      fileName: baseName,
      deletedAt: now,
      sourceArea,
      size: fileSize,
      isDirectory: isDir,
    };

    // 13. Insert DB entry (best-effort rollback on failure)
    try {
      this.repo.insert(entryToRow(entry));
    } catch (dbErr) {
      // Attempt to move the file back to its original location
      try {
        if (fs.existsSync(trashPath)) {
          if (isDir) {
            copyDirSync(trashPath, resolved);
            fs.rmSync(trashPath, { recursive: true, force: true });
          } else {
            fs.copyFileSync(trashPath, resolved);
            fs.unlinkSync(trashPath);
          }
        }
      } catch {
        // Best effort — if rollback also fails, we cannot recover
      }
      throw dbErr;
    }

    return entry;
  }

  async listTrash(args?: {
    rootPath?: string;
    sourceArea?: string;
  }): Promise<TrashEntry[]> {
    const rows = this.repo.findAll(args);
    return rows.map(rowToEntry);
  }

  async restoreTrashEntry(args: { id: string }): Promise<TrashEntry> {
    // 1. Look up the trash entry
    const row = this.repo.findById(args.id);
    if (!row) {
      throw new Error('TRASH_ENTRY_NOT_FOUND');
    }

    // 2. Verify the trash file still exists
    if (!fs.existsSync(row.trash_abs_path)) {
      throw new Error('TRASH_FILE_MISSING');
    }

    // 3. Determine destination (handle collisions)
    const isDirectory = row.is_directory === 1;
    let destination = row.original_abs_path;
    if (fs.existsSync(destination)) {
      destination = await generateUniquePath(destination, { isDirectory });
    }

    // 4. Recreate parent directories
    const parentDir = path.dirname(destination);
    fs.mkdirSync(parentDir, { recursive: true });

    // 5. Move the file back (with EXDEV cross-volume fallback)
    try {
      fs.renameSync(row.trash_abs_path, destination);
    } catch (err: any) {
      if (err.code === 'EXDEV') {
        if (isDirectory) {
          copyDirSync(row.trash_abs_path, destination);
          fs.rmSync(row.trash_abs_path, { recursive: true, force: true });
        } else {
          fs.copyFileSync(row.trash_abs_path, destination);
          fs.unlinkSync(row.trash_abs_path);
        }
      } else {
        throw err;
      }
    }

    // 6. Remove from database
    this.repo.deleteById(args.id);

    // 7. Return entry with updated path
    return {
      id: row.id,
      originalAbsPath: destination,
      trashAbsPath: row.trash_abs_path,
      rootAbsPath: row.root_abs_path,
      fileName: row.file_name,
      deletedAt: row.deleted_at,
      sourceArea: row.source_area,
      size: row.size,
      isDirectory,
    };
  }

  async deleteTrashEntryPermanently(args: { id: string }): Promise<void> {
    // 1. Look up the trash entry
    const row = this.repo.findById(args.id);
    if (!row) {
      throw new Error('TRASH_ENTRY_NOT_FOUND');
    }

    // 2. Delete the file from the trash
    fs.rmSync(row.trash_abs_path, { recursive: true, force: true });

    // 3. Remove from database
    this.repo.deleteById(args.id);

    // 4. Clean up empty date subdirectory (don't touch .doc-trash/ root)
    const dateDir = path.dirname(row.trash_abs_path);
    if (dateDir.includes('.doc-trash') && fs.existsSync(dateDir)) {
      if (fs.readdirSync(dateDir).length === 0) {
        fs.rmdirSync(dateDir);
      }
    }
  }

  async emptyTrash(args?: {
    rootPath?: string;
    sourceArea?: string;
  }): Promise<number> {
    const rows = this.repo.findAll(args);
    const dateDirs = new Set<string>();
    let deletedCount = 0;

    for (const row of rows) {
      try {
        // Delete the file from trash
        fs.rmSync(row.trash_abs_path, { recursive: true, force: true });

        // Remove from database
        this.repo.deleteById(row.id);

        // Track the date directory for later cleanup
        const dateDir = path.dirname(row.trash_abs_path);
        if (dateDir.includes('.doc-trash')) {
          dateDirs.add(dateDir);
        }

        deletedCount++;
      } catch {
        // Continue on error — skip entries that can't be deleted
      }
    }

    // Clean up empty date subdirectories
    for (const dateDir of dateDirs) {
      if (fs.existsSync(dateDir)) {
        try {
          if (fs.readdirSync(dateDir).length === 0) {
            fs.rmdirSync(dateDir);
          }
        } catch {
          // Best-effort cleanup
        }
      }
    }

    return deletedCount;
  }
}
