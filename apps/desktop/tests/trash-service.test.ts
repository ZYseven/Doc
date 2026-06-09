import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import Database from 'better-sqlite3';
import { TrashService } from '../src/main/trash-service.ts';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const MIGRATION_SQL = `
  CREATE TABLE IF NOT EXISTS trash_entries (
    id TEXT PRIMARY KEY,
    original_abs_path TEXT NOT NULL,
    trash_abs_path TEXT NOT NULL,
    root_abs_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    deleted_at TEXT NOT NULL,
    source_area TEXT NOT NULL CHECK(source_area IN ('local', 'workspace', 'external')),
    size INTEGER NOT NULL DEFAULT 0,
    is_directory INTEGER NOT NULL DEFAULT 0
  );
`;

interface TestContext {
  tempDir: string;
  rootDir: string;
  db: Database.Database;
  service: TrashService;
}

function setup(): TestContext {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trash-test-'));
  const rootDir = path.join(tempDir, 'root');
  fs.mkdirSync(rootDir, { recursive: true });

  const db = new Database(':memory:');
  db.exec(MIGRATION_SQL);

  const service = new TrashService(db);

  return { tempDir, rootDir, db, service };
}

function cleanup(ctx: TestContext): void {
  ctx.db.close();
  fs.rmSync(ctx.tempDir, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
// 1. moveToTrash — file success
// ---------------------------------------------------------------------------

test('moveToTrash — file success', async () => {
  const ctx = setup();
  try {
    const filePath = path.join(ctx.rootDir, 'test.md');
    fs.writeFileSync(filePath, 'hello world');

    const entry = await ctx.service.moveToTrash({
      targetPath: filePath,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    // File removed from original location
    assert.equal(fs.existsSync(filePath), false);

    // File moved to .doc-trash/<date>/
    assert.ok(entry.trashAbsPath.includes('.doc-trash'));
    assert.equal(fs.existsSync(entry.trashAbsPath), true);
    const restored = fs.readFileSync(entry.trashAbsPath, 'utf-8');
    assert.equal(restored, 'hello world');

    // Entry fields
    assert.equal(typeof entry.id, 'string');
    assert.ok(entry.id.length > 0);
    assert.equal(entry.originalAbsPath, filePath);
    assert.equal(entry.rootAbsPath, ctx.rootDir);
    assert.equal(entry.fileName, 'test.md');
    assert.equal(entry.sourceArea, 'local');
    assert.equal(entry.size, 'hello world'.length);
    assert.equal(entry.isDirectory, false);
    assert.ok(entry.deletedAt);

    // DB entry present
    const rows = ctx.db.prepare('SELECT * FROM trash_entries WHERE id = ?').all(entry.id) as unknown[];
    assert.equal(rows.length, 1);
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 2. moveToTrash — folder success
// ---------------------------------------------------------------------------

test('moveToTrash — folder success', async () => {
  const ctx = setup();
  try {
    const folderPath = path.join(ctx.rootDir, 'myfolder');
    fs.mkdirSync(folderPath);
    fs.writeFileSync(path.join(folderPath, 'nested.txt'), 'nested content');

    const entry = await ctx.service.moveToTrash({
      targetPath: folderPath,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    // Folder removed from original location
    assert.equal(fs.existsSync(folderPath), false);

    // isDirectory = 1 in DB
    const row = ctx.db.prepare('SELECT * FROM trash_entries WHERE id = ?').get(entry.id) as Record<string, unknown>;
    assert.equal(row.is_directory, 1);
    assert.equal(entry.isDirectory, true);

    // Trashed folder exists with nested file
    assert.equal(fs.existsSync(entry.trashAbsPath), true);
    assert.equal(fs.existsSync(path.join(entry.trashAbsPath, 'nested.txt')), true);
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 3. moveToTrash — auto-number collision
// ---------------------------------------------------------------------------

test('moveToTrash — auto-number collision', async () => {
  const ctx = setup();
  try {
    // First trash
    const file1 = path.join(ctx.rootDir, 'test.md');
    fs.writeFileSync(file1, 'first');
    const entry1 = await ctx.service.moveToTrash({
      targetPath: file1,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    // Recreate file with same name
    const file2 = path.join(ctx.rootDir, 'test.md');
    fs.writeFileSync(file2, 'second');
    const entry2 = await ctx.service.moveToTrash({
      targetPath: file2,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    // Both trash files exist
    assert.equal(fs.existsSync(entry1.trashAbsPath), true);
    assert.equal(fs.existsSync(entry2.trashAbsPath), true);

    // Second entry should have a different trash path (auto-numbered)
    assert.notEqual(entry1.trashAbsPath, entry2.trashAbsPath);

    // Verify content preserved
    assert.equal(fs.readFileSync(entry1.trashAbsPath, 'utf-8'), 'first');
    assert.equal(fs.readFileSync(entry2.trashAbsPath, 'utf-8'), 'second');

    // Second trash path should end with "test (1).md"
    assert.ok(path.basename(entry2.trashAbsPath).startsWith('test ('));
    assert.ok(path.basename(entry2.trashAbsPath).endsWith(').md'));
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 4. moveToTrash — reject .git path
// ---------------------------------------------------------------------------

test('moveToTrash — reject .git path', async () => {
  const ctx = setup();
  try {
    const gitDir = path.join(ctx.rootDir, '.git');
    fs.mkdirSync(gitDir);

    await assert.rejects(
      ctx.service.moveToTrash({
        targetPath: gitDir,
        rootPath: ctx.rootDir,
        sourceArea: 'local',
      }),
      (err: Error) => err.message.includes('PROTECTED_PATH'),
    );
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 5. moveToTrash — reject root directory
// ---------------------------------------------------------------------------

test('moveToTrash — reject root directory', async () => {
  const ctx = setup();
  try {
    await assert.rejects(
      ctx.service.moveToTrash({
        targetPath: ctx.rootDir,
        rootPath: ctx.rootDir,
        sourceArea: 'local',
      }),
      (err: Error) => err.message.includes('PROTECTED_PATH'),
    );
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 6. moveToTrash — reject path outside root
// ---------------------------------------------------------------------------

test('moveToTrash — reject path outside root', async () => {
  const ctx = setup();
  try {
    // Create a file outside rootDir
    const outsideFile = path.join(ctx.tempDir, 'outside.txt');
    fs.writeFileSync(outsideFile, 'outside');

    await assert.rejects(
      ctx.service.moveToTrash({
        targetPath: outsideFile,
        rootPath: ctx.rootDir,
        sourceArea: 'local',
      }),
      (err: Error) => err.message.includes('INVALID_PATH'),
    );
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 7. moveToTrash — reject invalid sourceArea
// ---------------------------------------------------------------------------

test('moveToTrash — reject invalid sourceArea', async () => {
  const ctx = setup();
  try {
    const filePath = path.join(ctx.rootDir, 'test.md');
    fs.writeFileSync(filePath, 'hello');

    await assert.rejects(
      ctx.service.moveToTrash({
        targetPath: filePath,
        rootPath: ctx.rootDir,
        sourceArea: 'invalid',
      }),
      (err: Error) => err.message.includes('INVALID_SOURCE_AREA'),
    );
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 8. restoreTrashEntry — restore to free path
// ---------------------------------------------------------------------------

test('restoreTrashEntry — restore to free path', async () => {
  const ctx = setup();
  try {
    const filePath = path.join(ctx.rootDir, 'restore.md');
    fs.writeFileSync(filePath, 'restore me');

    const trashed = await ctx.service.moveToTrash({
      targetPath: filePath,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    // File gone from original
    assert.equal(fs.existsSync(filePath), false);

    // Restore
    const restored = await ctx.service.restoreTrashEntry({ id: trashed.id });

    // File back at original path
    assert.equal(fs.existsSync(filePath), true);
    assert.equal(fs.readFileSync(filePath, 'utf-8'), 'restore me');
    assert.equal(restored.originalAbsPath, filePath);

    // DB entry deleted
    const rows = ctx.db.prepare('SELECT * FROM trash_entries WHERE id = ?').all(trashed.id) as unknown[];
    assert.equal(rows.length, 0);
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 9. restoreTrashEntry — collision auto-number
// ---------------------------------------------------------------------------

test('restoreTrashEntry — collision auto-number', async () => {
  const ctx = setup();
  try {
    const filePath = path.join(ctx.rootDir, 'collision.md');
    fs.writeFileSync(filePath, 'original');

    const trashed = await ctx.service.moveToTrash({
      targetPath: filePath,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    // Create a new file at the original path (simulates collision)
    fs.writeFileSync(filePath, 'new file at original spot');

    // Restore — should be auto-numbered
    const restored = await ctx.service.restoreTrashEntry({ id: trashed.id });

    // Original path has the new file
    assert.equal(fs.readFileSync(filePath, 'utf-8'), 'new file at original spot');

    // Restored path should be different (auto-numbered)
    assert.notEqual(restored.originalAbsPath, filePath);
    assert.ok(restored.originalAbsPath.includes('collision ('));

    // Restored content is the original
    assert.equal(fs.readFileSync(restored.originalAbsPath, 'utf-8'), 'original');
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 10. restoreTrashEntry — missing parent dir
// ---------------------------------------------------------------------------

test('restoreTrashEntry — missing parent dir', async () => {
  const ctx = setup();
  try {
    // Create nested dirs
    const nestedDir = path.join(ctx.rootDir, 'a', 'b');
    fs.mkdirSync(nestedDir, { recursive: true });
    const filePath = path.join(nestedDir, 'nested.md');
    fs.writeFileSync(filePath, 'deeply nested');

    const trashed = await ctx.service.moveToTrash({
      targetPath: filePath,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    // Delete the parent directories
    fs.rmSync(path.join(ctx.rootDir, 'a'), { recursive: true, force: true });
    assert.equal(fs.existsSync(path.join(ctx.rootDir, 'a')), false);

    // Restore — parent dirs should be recreated
    const restored = await ctx.service.restoreTrashEntry({ id: trashed.id });

    // File back at original location
    assert.equal(fs.existsSync(filePath), true);
    assert.equal(fs.readFileSync(filePath, 'utf-8'), 'deeply nested');
    assert.equal(restored.originalAbsPath, filePath);
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 11. restoreTrashEntry — error on missing DB entry
// ---------------------------------------------------------------------------

test('restoreTrashEntry — error on missing DB entry', async () => {
  const ctx = setup();
  try {
    await assert.rejects(
      ctx.service.restoreTrashEntry({ id: 'nonexistent-id-12345' }),
      (err: Error) => err.message.includes('TRASH_ENTRY_NOT_FOUND'),
    );
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 12. deleteTrashEntryPermanently — file + DB both removed
// ---------------------------------------------------------------------------

test('deleteTrashEntryPermanently — file + DB both removed', async () => {
  const ctx = setup();
  try {
    const filePath = path.join(ctx.rootDir, 'permanent.md');
    fs.writeFileSync(filePath, 'delete forever');

    const trashed = await ctx.service.moveToTrash({
      targetPath: filePath,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    const trashPath = trashed.trashAbsPath;
    assert.equal(fs.existsSync(trashPath), true);

    // Permanent delete
    await ctx.service.deleteTrashEntryPermanently({ id: trashed.id });

    // File gone from trash
    assert.equal(fs.existsSync(trashPath), false);

    // DB entry gone
    const rows = ctx.db.prepare('SELECT * FROM trash_entries WHERE id = ?').all(trashed.id) as unknown[];
    assert.equal(rows.length, 0);
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 13. emptyTrash — all entries cleared
// ---------------------------------------------------------------------------

test('emptyTrash — all entries cleared', async () => {
  const ctx = setup();
  try {
    // Trash 3 files
    const files = ['one.md', 'two.md', 'three.md'];
    const trashPaths: string[] = [];

    for (const name of files) {
      const fp = path.join(ctx.rootDir, name);
      fs.writeFileSync(fp, `content ${name}`);
      const entry = await ctx.service.moveToTrash({
        targetPath: fp,
        rootPath: ctx.rootDir,
        sourceArea: 'local',
      });
      trashPaths.push(entry.trashAbsPath);
    }

    // Verify all in trash
    for (const tp of trashPaths) {
      assert.equal(fs.existsSync(tp), true);
    }

    // Empty
    const count = await ctx.service.emptyTrash();

    // Returns count = 3
    assert.equal(count, 3);

    // All files removed
    for (const tp of trashPaths) {
      assert.equal(fs.existsSync(tp), false);
    }

    // All DB entries removed
    const allRows = ctx.db.prepare('SELECT * FROM trash_entries').all() as unknown[];
    assert.equal(allRows.length, 0);
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 14. listTrash — returns correct records
// ---------------------------------------------------------------------------

test('listTrash — returns correct records', async () => {
  const ctx = setup();
  try {
    // Trash 2 files with different sourceAreas
    const file1 = path.join(ctx.rootDir, 'local.md');
    fs.writeFileSync(file1, 'local');
    await ctx.service.moveToTrash({
      targetPath: file1,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    const file2 = path.join(ctx.rootDir, 'workspace.md');
    fs.writeFileSync(file2, 'workspace');
    await ctx.service.moveToTrash({
      targetPath: file2,
      rootPath: ctx.rootDir,
      sourceArea: 'workspace',
    });

    // List all
    const all = await ctx.service.listTrash();
    assert.equal(all.length, 2);

    // Check both sourceAreas present
    const areas = all.map((e) => e.sourceArea).sort();
    assert.deepEqual(areas, ['local', 'workspace']);
  } finally {
    cleanup(ctx);
  }
});

// ---------------------------------------------------------------------------
// 15. listTrash — filter by sourceArea
// ---------------------------------------------------------------------------

test('listTrash — filter by sourceArea', async () => {
  const ctx = setup();
  try {
    // Trash 1 local + 1 workspace
    const localFile = path.join(ctx.rootDir, 'local.md');
    fs.writeFileSync(localFile, 'local');
    await ctx.service.moveToTrash({
      targetPath: localFile,
      rootPath: ctx.rootDir,
      sourceArea: 'local',
    });

    const wsFile = path.join(ctx.rootDir, 'workspace.md');
    fs.writeFileSync(wsFile, 'workspace');
    await ctx.service.moveToTrash({
      targetPath: wsFile,
      rootPath: ctx.rootDir,
      sourceArea: 'workspace',
    });

    // Filter by sourceArea='local'
    const localOnly = await ctx.service.listTrash({ sourceArea: 'local' });
    assert.equal(localOnly.length, 1);
    assert.equal(localOnly[0].sourceArea, 'local');
    assert.equal(localOnly[0].fileName, 'local.md');

    // Filter by sourceArea='workspace'
    const wsOnly = await ctx.service.listTrash({ sourceArea: 'workspace' });
    assert.equal(wsOnly.length, 1);
    assert.equal(wsOnly[0].sourceArea, 'workspace');
    assert.equal(wsOnly[0].fileName, 'workspace.md');
  } finally {
    cleanup(ctx);
  }
});
