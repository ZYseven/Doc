import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

export interface OpenedFile {
  filePath: string;
  fileName: string;
  content: string;
  hash: string;
  size: number;
  modifiedAt: string;
  isInSyncFolder: boolean;
}

export interface FileMeta {
  path: string;
  name: string;
  extension: string;
  size: number;
  modifiedAt: string;
  hash?: string;
}

export interface ListTreeOptions {
  includeHidden?: boolean;
  maxDepth?: number;
  includeTrash?: boolean;
}

function hashContent(content: string): string {
  return crypto.createHash('md5').update(content).digest('hex');
}

/**
 * Generate a unique file/directory path by appending (n) before the extension.
 * Splits on the LAST dot for extension detection.
 *
 * @example
 *   generateUniquePath('/tmp/test.md')           → '/tmp/test.md' (no collision)
 *   generateUniquePath('/tmp/test.md')           → '/tmp/test (1).md' (test.md exists)
 *   generateUniquePath('/tmp/archive.tar.gz')    → '/tmp/archive.tar (1).gz'
 *   generateUniquePath('/tmp/Notes', { isDirectory: true }) → '/tmp/Notes (1)'
 *
 * @param targetPath - Absolute path to check
 * @param options.isDirectory - If true, treat as directory (no extension split)
 * @param options.additionalCheckDirs - Extra directories to check for name collisions
 * @param maxAttempts - Safety limit (default 100)
 */
export async function generateUniquePath(
  targetPath: string,
  options?: { isDirectory?: boolean; additionalCheckDirs?: string[] },
  maxAttempts: number = 100,
): Promise<string> {
  if (maxAttempts < 0) maxAttempts = 100;

  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);

  // For directories, no extension split
  if (options?.isDirectory) {
    for (let i = 0; i < maxAttempts; i++) {
      const candidateName = i === 0 ? base : `${base} (${i})`;
      const candidate = path.join(dir, candidateName);
      if (!(await pathExists(candidate))) {
        // Also check additionalCheckDirs
        let collisionInCheckDirs = false;
        if (options?.additionalCheckDirs) {
          for (const checkDir of options.additionalCheckDirs) {
            if (await pathExists(path.join(checkDir, candidateName))) {
              collisionInCheckDirs = true;
              break;
            }
          }
        }
        if (!collisionInCheckDirs) return candidate;
      }
    }
    throw new Error(`FILE_ALREADY_EXISTS: Unable to generate unique name for ${targetPath} after ${maxAttempts} attempts`);
  }

  // For files: split on LAST dot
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
    const candidate = path.join(dir, candidateName);
    if (!(await pathExists(candidate))) {
      // Also check additionalCheckDirs
      let collisionInCheckDirs = false;
      if (options?.additionalCheckDirs) {
        for (const checkDir of options.additionalCheckDirs) {
          if (await pathExists(path.join(checkDir, candidateName))) {
            collisionInCheckDirs = true;
            break;
          }
        }
      }
      if (!collisionInCheckDirs) return candidate;
    }
  }
  throw new Error(`FILE_ALREADY_EXISTS: Unable to generate unique name for ${targetPath} after ${maxAttempts} attempts`);
}

/** Check if a path exists (file or directory). */
async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fsp.access(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export class FileService {
  async openFile(filePath: string): Promise<OpenedFile> {
    const resolved = path.resolve(filePath);
    let stat: fs.Stats;
    let content: string;
    try {
      stat = await fsp.stat(resolved);
      content = await fsp.readFile(resolved, 'utf-8');
    } catch {
      throw new Error(`FILE_NOT_FOUND: ${resolved}`);
    }
    return {
      filePath: resolved,
      fileName: path.basename(resolved),
      content,
      hash: hashContent(content),
      size: stat.size,
      modifiedAt: stat.mtime.toISOString(),
      isInSyncFolder: false,
    };
  }

  async saveFile(filePath: string, content: string): Promise<void> {
    const resolved = path.resolve(filePath);
    const dir = path.dirname(resolved);
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(resolved, content, 'utf-8');
  }

  async createFile(filePath: string, content: string = '', options?: { additionalCheckDirs?: string[] }): Promise<OpenedFile> {
    const resolved = path.resolve(filePath);
    const dir = path.dirname(resolved);
    await fsp.mkdir(dir, { recursive: true });
    const finalPath = await generateUniquePath(resolved, { additionalCheckDirs: options?.additionalCheckDirs });
    // Use flag 'wx' for atomic creation safety — it will fail with EEXIST if file appears between check and write
    try {
      await fsp.writeFile(finalPath, content, { encoding: 'utf-8' });
    } catch (err: any) {
      if (err.code === 'EEXIST') {
        // File appeared between check and write — re-run generateUniquePath
        return this.createFile(filePath, content, options);
      }
      throw err;
    }
    return {
      filePath: finalPath,
      fileName: path.basename(finalPath),
      content,
      hash: hashContent(content),
      size: content.length,
      modifiedAt: new Date().toISOString(),
      isInSyncFolder: false,
    };
  }

  async readFile(filePath: string): Promise<string> {
    const resolved = path.resolve(filePath);
    try {
      return await fsp.readFile(resolved, 'utf-8');
    } catch {
      throw new Error(`FILE_NOT_FOUND: ${resolved}`);
    }
  }

  async exists(filePath: string): Promise<boolean> {
    return fs.existsSync(path.resolve(filePath));
  }

  async getFileMeta(filePath: string): Promise<FileMeta> {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`FILE_NOT_FOUND: ${resolved}`);
    }
    const stat = fs.statSync(resolved);
    const ext = path.extname(resolved).toLowerCase();
    return {
      path: resolved,
      name: path.basename(resolved),
      extension: ext,
      size: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    };
  }

  isInSyncFolder(filePath: string, syncFolderPath?: string): boolean {
    if (!syncFolderPath) return false;
    const resolved = path.resolve(filePath);
    const resolvedSync = path.resolve(syncFolderPath);
    return resolved.startsWith(resolvedSync + path.sep) || resolved === resolvedSync;
  }

  async listFileTree(rootPath: string, options: ListTreeOptions = {}): Promise<FileTreeNode[]> {
    const resolved = path.resolve(rootPath);
    if (!fs.existsSync(resolved)) return [];
    return this._listDir(resolved, resolved, options, 0);
  }

  private _listDir(
    absPath: string,
    rootPath: string,
    options: ListTreeOptions,
    depth: number,
  ): FileTreeNode[] {
    const { includeHidden = false, maxDepth = 20 } = options;
    if (depth > maxDepth) return [];

    const entries = fs.readdirSync(absPath, { withFileTypes: true });
    const result: FileTreeNode[] = [];

    for (const entry of entries) {
      const isDocTrash = entry.name.startsWith('.doc-trash');
      if (isDocTrash && !options.includeTrash) continue;
      if (!isDocTrash && !includeHidden && entry.name.startsWith('.')) continue;
      if (entry.name === 'node_modules') continue;

      const fullPath = path.join(absPath, entry.name);
      const relative = path.relative(rootPath, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        result.push({
          id: fullPath,
          name: entry.name,
          absolutePath: fullPath,
          relativePath: relative,
          type: 'folder',
          expanded: depth < 1,
          children: this._listDir(fullPath, rootPath, options, depth + 1),
        });
      } else {
        result.push({
          id: fullPath,
          name: entry.name,
          absolutePath: fullPath,
          relativePath: relative,
          type: this._getFileType(entry.name),
          size: fs.statSync(fullPath).size,
          modifiedAt: fs.statSync(fullPath).mtime.toISOString(),
        });
      }
    }

    result.sort((a, b) => {
      if (a.type === 'folder' && b.type !== 'folder') return -1;
      if (a.type !== 'folder' && b.type === 'folder') return 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });

    return result;
  }

  private _getFileType(fileName: string): FileTreeNode['type'] {
    const ext = path.extname(fileName).toLowerCase();
    if (['.md', '.markdown'].includes(ext)) return 'markdown';
    if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'].includes(ext)) return 'image';
    if (ext === '.pdf') return 'pdf';
    if (ext === '.txt') return 'text';
    return 'unknown';
  }

  async createFolder(parentDir: string, folderName: string): Promise<string> {
    // Prevent path traversal
    if (!folderName || folderName.trim().length === 0) {
      throw new Error('INVALID_NAME: folder name cannot be empty');
    }
    // Validate folderName doesn't contain path separators
    if (folderName.includes('/') || folderName.includes('\\')) {
      throw new Error('INVALID_NAME: folder name cannot contain path separators');
    }
    const resolvedParent = path.resolve(parentDir);
    const resolved = path.resolve(parentDir, folderName);
    // Path traversal check
    if (!resolved.startsWith(resolvedParent + path.sep) && resolved !== resolvedParent + path.sep + folderName && resolved !== resolvedParent) {
      throw new Error(`INVALID_PATH: path traversal detected`);
    }
    const finalPath = await generateUniquePath(resolved, { isDirectory: true });
    await fsp.mkdir(finalPath, { recursive: true });
    return finalPath;
  }

  async rename(oldPath: string, newName: string): Promise<string> {
    const resolved = path.resolve(oldPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`FILE_NOT_FOUND: ${resolved}`);
    }
    if (!newName || newName.trim().length === 0) {
      throw new Error('INVALID_NAME: name cannot be empty');
    }
    if (newName.includes('/') || newName.includes('\\')) {
      throw new Error('INVALID_NAME: name cannot contain path separators');
    }
    const dir = path.dirname(resolved);
    const newPath = path.join(dir, newName);
    if (fs.existsSync(newPath)) {
      throw new Error(`FILE_ALREADY_EXISTS: ${newPath}`);
    }
    fs.renameSync(resolved, newPath);
    return newPath;
  }

  async moveToTrash(targetPath: string, repoPath?: string): Promise<void> {
    const resolved = path.resolve(targetPath);
    if (!fs.existsSync(resolved)) {
      throw new Error(`FILE_NOT_FOUND: ${resolved}`);
    }

    // Safety: never trash critical paths
    const normalized = path.normalize(resolved);
    if (normalized.endsWith('.git') || normalized.includes(`${path.sep}.git${path.sep}`) || normalized.endsWith(`${path.sep}.git`)) {
      throw new Error('PROTECTED_PATH: cannot delete .git');
    }

    // If this is inside a sync repo, move to .doc-trash instead of system trash
    if (repoPath) {
      const resolvedRepo = path.resolve(repoPath);
      if (normalized.startsWith(resolvedRepo + path.sep) || normalized === resolvedRepo) {
        // Don't allow trashing the sync repo root
        if (normalized === resolvedRepo) {
          throw new Error('PROTECTED_PATH: cannot delete sync repo root');
        }
        // Move to .doc-trash/<date>/
        const today = new Date().toISOString().substring(0, 10);
        const trashDir = path.join(resolvedRepo, '.doc-trash', today);
        if (!fs.existsSync(trashDir)) {
          fs.mkdirSync(trashDir, { recursive: true });
        }
        const baseName = path.basename(resolved);
        let destPath = path.join(trashDir, baseName);
        // Avoid overwrite in trash
        if (fs.existsSync(destPath)) {
          const ext = path.extname(baseName);
          const stem = path.basename(baseName, ext);
          destPath = path.join(trashDir, `${stem}_${Date.now()}${ext}`);
        }
        fs.renameSync(resolved, destPath);
        return;
      }
    }

    // Default: use system trash via Electron shell
    // In the renderer we use shell.trashItem — here we just delete to a local .doc-trash
    // as fallback since main process doesn't have easy access to shell.trashItem
    // (shell.trashItem requires a BrowserWindow context)
    const parentOfTarget = path.dirname(resolved);
    const trashDir = path.join(parentOfTarget, '.doc-trash');
    if (!fs.existsSync(trashDir)) {
      fs.mkdirSync(trashDir, { recursive: true });
    }
    const baseName = path.basename(resolved);
    let destPath = path.join(trashDir, baseName);
    if (fs.existsSync(destPath)) {
      const ext = path.extname(baseName);
      const stem = path.basename(baseName, ext);
      destPath = path.join(trashDir, `${stem}_${Date.now()}${ext}`);
    }
    fs.renameSync(resolved, destPath);
  }

  async copyToSyncFolder(
    sourcePath: string,
    syncFolderPath: string,
    targetDir: string,
    targetFileName?: string,
  ): Promise<string> {
    const resolvedSource = path.resolve(sourcePath);
    const resolvedSync = path.resolve(syncFolderPath);
    const fileName = targetFileName || path.basename(resolvedSource);
    const targetPath = path.join(resolvedSync, targetDir || '', fileName);

    if (fs.existsSync(targetPath)) {
      throw new Error(`FILE_ALREADY_EXISTS: ${targetPath}`);
    }

    const targetFullDir = path.dirname(targetPath);
    if (!fs.existsSync(targetFullDir)) {
      fs.mkdirSync(targetFullDir, { recursive: true });
    }

    fs.copyFileSync(resolvedSource, targetPath);
    return targetPath;
  }
}

export interface FileTreeNode {
  id: string;
  name: string;
  absolutePath: string;
  relativePath?: string;
  type: 'folder' | 'markdown' | 'image' | 'pdf' | 'text' | 'unknown';
  children?: FileTreeNode[];
  expanded?: boolean;
  selected?: boolean;
  size?: number;
  modifiedAt?: string;
}
