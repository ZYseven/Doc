import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { DocumentBindingService } from './document-binding-service.ts';
import { TrackedDocumentRepo } from './db/tracked-document-repo.ts';
import { closeDb, initDb } from './db/sqlite.ts';
import { runProcess } from './async-process.ts';

function makeInMemoryRepo() {
  const db = new Database(':memory:');
  // Run migration manually for in-memory DB
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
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
  `);
  return new TrackedDocumentRepo(db);
}

async function makeFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'doc-binding-'));
  const syncRoot = path.join(root, 'sync-repo');
  const workspaceRoot = path.join(root, 'workspace');
  await fs.mkdir(path.join(syncRoot, 'Projects'), { recursive: true });
  await fs.mkdir(path.join(workspaceRoot, 'Projects'), { recursive: true });
  const repo = makeInMemoryRepo();
  const service = new DocumentBindingService({ syncRoot, workspaceRoot }, repo);
  return { root, syncRoot, workspaceRoot, repo, service };
}

async function makeFileBackedFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'doc-binding-filedb-'));
  const syncRoot = path.join(root, 'sync-repo');
  const workspaceRoot = path.join(root, 'workspace');
  const dbPath = path.join(root, 'doc.sqlite');
  await fs.mkdir(path.join(syncRoot, 'Projects'), { recursive: true });
  await fs.mkdir(path.join(workspaceRoot, 'Projects'), { recursive: true });
  const db = initDb(dbPath);
  const repo = new TrackedDocumentRepo(db);
  const service = new DocumentBindingService({ syncRoot, workspaceRoot }, repo);
  return { root, syncRoot, workspaceRoot, dbPath, repo, service };
}

test('openSyncDocument creates a workspace copy when no binding exists', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Plan\n');

  const result = await service.openSyncDocument('Projects/Plan.md');

  assert.equal(result.sourceKind, 'workspace');
  assert.equal(result.sourceAbsPath, path.join(workspaceRoot, 'Projects', 'Plan.md'));
  assert.equal(await fs.readFile(result.sourceAbsPath, 'utf8'), '# Plan\n');
});

test('openSyncDocument persists binding to database', async () => {
  const { syncRoot, workspaceRoot, repo } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Plan\n');

  const service = new DocumentBindingService({ syncRoot, workspaceRoot }, repo);
  const result = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(result.sourceKind, 'workspace');

  // Verify in DB
  const row = repo.findBySyncRelPath('Projects/Plan.md');
  assert.ok(row);
  assert.equal(row.source_kind, 'workspace');
});

test('binding persists across service recreations (simulates app restart)', async () => {
  const { syncRoot, workspaceRoot, repo } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Plan\n');

  // First service instance — creates binding
  const service1 = new DocumentBindingService({ syncRoot, workspaceRoot }, repo);
  await service1.openSyncDocument('Projects/Plan.md');

  // Second service instance — same repo, simulates restart
  const service2 = new DocumentBindingService({ syncRoot, workspaceRoot }, repo);
  const result = await service2.openSyncDocument('Projects/Plan.md');

  assert.equal(result.sourceKind, 'workspace');
  assert.equal(result.sourceAbsPath, path.join(workspaceRoot, 'Projects', 'Plan.md'));
});

test('binding persists after closing and reopening a file-backed SQLite database', async () => {
  const { syncRoot, workspaceRoot, dbPath, service } = await makeFileBackedFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Plan\n');

  await service.openSyncDocument('Projects/Plan.md');
  closeDb();

  const reopenedDb = initDb(dbPath);
  const reopenedRepo = new TrackedDocumentRepo(reopenedDb);
  const reopenedService = new DocumentBindingService({ syncRoot, workspaceRoot }, reopenedRepo);
  const result = await reopenedService.openSyncDocument('Projects/Plan.md');

  assert.equal(result.sourceKind, 'workspace');
  assert.equal(result.sourceAbsPath, path.join(workspaceRoot, 'Projects', 'Plan.md'));
  closeDb();
});

test('external binding persists across service recreations', async () => {
  const { root, syncRoot, workspaceRoot, repo } = await makeFixture();
  const externalPath = path.join(root, 'external-plan.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');
  await fs.writeFile(externalPath, '# External\n');

  // First service: bind external
  const service1 = new DocumentBindingService({ syncRoot, workspaceRoot }, repo);
  await service1.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: externalPath,
  });

  // Second service: should prefer external
  const service2 = new DocumentBindingService({ syncRoot, workspaceRoot }, repo);
  const result = await service2.openSyncDocument('Projects/Plan.md');
  assert.equal(result.sourceKind, 'external');
  assert.equal(result.sourceAbsPath, externalPath);
});

test('openSyncDocument prefers an existing external binding when source exists', async () => {
  const { root, syncRoot, workspaceRoot, service } = await makeFixture();
  const externalPath = path.join(root, 'external-plan.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');
  await fs.writeFile(externalPath, '# Baseline\n');

  await service.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: externalPath,
  });

  const result = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(result.sourceKind, 'external');
  assert.equal(result.sourceAbsPath, externalPath);
});

test('refreshTrackedStatus returns missing_source when external binding target disappeared', async () => {
  const { root, syncRoot, workspaceRoot, service } = await makeFixture();
  const externalPath = path.join(root, 'external-plan.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');
  await fs.writeFile(externalPath, '# Baseline\n');

  await service.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: externalPath,
  });
  await fs.rm(externalPath);

  const status = await service.refreshTrackedStatus('Projects/Plan.md');
  assert.equal(status.contentStatus, 'missing_source');
});

test('runProcess resolves stdout asynchronously', async () => {
  const result = await runProcess(process.execPath, ['-e', 'process.stdout.write("ok")']);
  assert.equal(result.stdout, 'ok');
  assert.equal(result.exitCode, 0);
});

test('rebindExternal switches binding to a new external source', async () => {
  const { root, syncRoot, workspaceRoot, service } = await makeFixture();
  const external1 = path.join(root, 'ext1.md');
  const external2 = path.join(root, 'ext2.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');
  await fs.writeFile(external1, '# Ext1\n');
  await fs.writeFile(external2, '# Ext2\n');

  await service.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: external1,
  });

  const rebound = await service.rebindExternal({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: external2,
  });
  assert.equal(rebound.sourceKind, 'external');
  assert.equal(rebound.sourceAbsPath, external2);
});

test('switchToWorkspace persists update to database', async () => {
  const { root, syncRoot, workspaceRoot, service, repo } = await makeFixture();
  const externalPath = path.join(root, 'ext.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');
  await fs.writeFile(externalPath, '# External\n');

  await service.openSyncDocument('Projects/Plan.md');
  await service.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: externalPath,
  });
  const switched = await service.switchToWorkspace('Projects/Plan.md');
  assert.equal(switched.sourceKind, 'workspace');
  assert.equal(switched.sourceAbsPath, path.join(workspaceRoot, 'Projects', 'Plan.md'));

  // Verify in DB
  const row = repo.findBySyncRelPath('Projects/Plan.md');
  assert.equal(row.source_kind, 'workspace');
  assert.equal(row.source_abs_path, path.join(workspaceRoot, 'Projects', 'Plan.md'));
  assert.equal(row.last_sync_hash, null);
  assert.equal(row.last_source_hash, null);
  assert.equal(row.last_compared_at, null);
});

test('refreshTrackedStatus persists hash fields to database', async () => {
  const { syncRoot, workspaceRoot, service, repo } = await makeFixture();
  const content = '# Plan\n';
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), content);

  const opened = await service.openSyncDocument('Projects/Plan.md');
  await service.refreshTrackedStatus('Projects/Plan.md');

  const row = repo.findBySyncRelPath('Projects/Plan.md');
  assert.ok(row.last_sync_hash);
  assert.ok(row.last_source_hash);
  assert.ok(row.last_compared_at);
  assert.equal(row.source_exists, 1);
});

test('rebindExternal clears stale comparison fields for the new source binding', async () => {
  const { root, syncRoot, workspaceRoot, service, repo } = await makeFixture();
  const external1 = path.join(root, 'ext1.md');
  const external2 = path.join(root, 'ext2.md');
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');
  await fs.writeFile(external1, '# Baseline\n');
  await fs.writeFile(external2, '# External 2\n');

  await service.bindExternalSource({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: external1,
  });
  await service.refreshTrackedStatus('Projects/Plan.md');

  await service.rebindExternal({
    syncRelPath: 'Projects/Plan.md',
    sourceAbsPath: external2,
  });

  const row = repo.findBySyncRelPath('Projects/Plan.md');
  assert.equal(row.source_abs_path, external2);
  assert.equal(row.last_sync_hash, null);
  assert.equal(row.last_source_hash, null);
  assert.equal(row.last_compared_at, null);
});

test('refreshTrackedStatus returns synced when content matches after edit and revert', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  const content = '# Plan\n';
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), content);

  const opened = await service.openSyncDocument('Projects/Plan.md');

  await fs.writeFile(opened.sourceAbsPath, '# Edited\n');
  const editedStatus = await service.refreshTrackedStatus('Projects/Plan.md');
  assert.equal(editedStatus.contentStatus, 'unsynced');

  await fs.writeFile(opened.sourceAbsPath, content);
  const revertedStatus = await service.refreshTrackedStatus('Projects/Plan.md');
  assert.equal(revertedStatus.contentStatus, 'synced');
});

test('openSyncDocument does NOT overwrite an existing workspace binding when workspace file exists', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');

  const first = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(first.sourceKind, 'workspace');

  await fs.writeFile(first.sourceAbsPath, '# Local edits\n');
  const modified = await fs.readFile(first.sourceAbsPath, 'utf8');
  assert.equal(modified, '# Local edits\n');

  const second = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(second.sourceKind, 'workspace');
  assert.equal(second.sourceAbsPath, first.sourceAbsPath);

  const after = await fs.readFile(first.sourceAbsPath, 'utf8');
  assert.equal(after, '# Local edits\n');
});

test('openSyncDocument re-creates workspace copy when workspace binding exists but file is missing', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');

  const first = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(first.sourceKind, 'workspace');

  await fs.rm(first.sourceAbsPath);

  const second = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(second.sourceKind, 'workspace');
  assert.equal(second.sourceAbsPath, first.sourceAbsPath);
  assert.equal(await fs.readFile(second.sourceAbsPath, 'utf8'), '# Baseline\n');
});

test('writeTrackedSourceToBaseline copies source content to sync baseline', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');

  await service.openSyncDocument('Projects/Plan.md');

  const wsp = path.join(workspaceRoot, 'Projects', 'Plan.md');
  await fs.writeFile(wsp, '# Edited in workspace\n');

  const beforeSync = await fs.readFile(path.join(syncRoot, 'Projects', 'Plan.md'), 'utf8');
  assert.equal(beforeSync, '# Baseline\n');

  await service.writeTrackedSourceToBaseline('Projects/Plan.md');

  const afterSync = await fs.readFile(path.join(syncRoot, 'Projects', 'Plan.md'), 'utf8');
  assert.equal(afterSync, '# Edited in workspace\n');
});

test('writeTrackedSourceToBaseline then refreshTrackedStatus returns synced', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Baseline\n');

  await service.openSyncDocument('Projects/Plan.md');

  const wsp = path.join(workspaceRoot, 'Projects', 'Plan.md');
  await fs.writeFile(wsp, '# Edited\n');

  const before = await service.refreshTrackedStatus('Projects/Plan.md');
  assert.equal(before.contentStatus, 'unsynced');

  await service.writeTrackedSourceToBaseline('Projects/Plan.md');

  const after = await service.refreshTrackedStatus('Projects/Plan.md');
  assert.equal(after.contentStatus, 'synced');
});

test('createWorkspaceDocument creates file at workspace path, not in sync repo', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  const result = await service.createWorkspaceDocument({
    parentSyncRelDir: 'Projects',
    fileName: 'Plan.md',
    content: '# Plan\n',
  });
  // File exists in workspace
  assert.equal(result.sourceKind, 'workspace');
  assert.equal(result.sourceAbsPath, path.join(workspaceRoot, 'Projects', 'Plan.md'));
  assert.equal(await fs.readFile(result.sourceAbsPath, 'utf8'), '# Plan\n');
  // File does NOT exist in sync repo
  await assert.rejects(
    () => fs.access(path.join(syncRoot, 'Projects', 'Plan.md')),
    /ENOENT|no such file/,
  );
});

test('createWorkspaceDocument persists binding to database', async () => {
  const { syncRoot, workspaceRoot, service, repo } = await makeFixture();
  const result = await service.createWorkspaceDocument({
    parentSyncRelDir: 'Projects',
    fileName: 'Plan.md',
  });
  const row = repo.findBySyncRelPath('Projects/Plan.md');
  assert.ok(row);
  assert.equal(row.source_kind, 'workspace');
  assert.equal(row.source_abs_path, result.sourceAbsPath);
});

test('createWorkspaceDocument auto-numbers when workspace file already exists', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  // Create first
  const r1 = await service.createWorkspaceDocument({ parentSyncRelDir: '', fileName: 'README.md' });
  assert.equal(r1.syncRelPath, 'README.md');
  // Create second — should auto-number
  const r2 = await service.createWorkspaceDocument({ parentSyncRelDir: '', fileName: 'README.md' });
  assert.equal(r2.syncRelPath, 'README (1).md');
  assert.equal(r2.workspaceAbsPath, path.join(workspaceRoot, 'README (1).md'));
  // First file still exists unchanged
  const content = await fs.readFile(r1.sourceAbsPath, 'utf8');
  assert.equal(content, '');
});

test('createWorkspaceDocument auto-numbers when sync repo file exists but has no binding', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  // Create a file directly in sync repo (simulating pre-existing file from clone)
  await fs.writeFile(path.join(syncRoot, 'README.md'), '# From clone\n');
  const result = await service.createWorkspaceDocument({ parentSyncRelDir: '', fileName: 'README.md' });
  // Should auto-number because README.md exists in sync repo
  assert.equal(result.syncRelPath, 'README (1).md');
  assert.equal(result.sourceAbsPath, path.join(workspaceRoot, 'README (1).md'));
});

test('openSyncDocument materializes sync file when no binding exists (existing behavior)', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  await fs.writeFile(path.join(syncRoot, 'Projects', 'Plan.md'), '# Plan\n');
  const result = await service.openSyncDocument('Projects/Plan.md');
  assert.equal(result.sourceKind, 'workspace');
  assert.equal(await fs.readFile(result.sourceAbsPath, 'utf8'), '# Plan\n');
});

test('writeTrackedSourceToBaseline creates sync file after createWorkspaceDocument', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  const created = await service.createWorkspaceDocument({
    parentSyncRelDir: '', fileName: 'New.md', content: '# New\n',
  });
  // File not in sync repo yet
  const syncPath = path.join(syncRoot, 'New.md');
  await assert.rejects(() => fs.access(syncPath), /ENOENT|no such file/);
  // Write to baseline
  await service.writeTrackedSourceToBaseline('New.md');
  // Now file exists in sync repo
  await fs.access(syncPath); // no throw = exists
  const content = await fs.readFile(syncPath, 'utf8');
  assert.equal(content, '# New\n');
});

test('createWorkspaceDocument works with empty parentSyncRelDir', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  const result = await service.createWorkspaceDocument({ parentSyncRelDir: '', fileName: 'Root.md' });
  assert.equal(result.syncRelPath, 'Root.md');
  assert.equal(result.workspaceAbsPath, path.join(workspaceRoot, 'Root.md'));
});

test('createWorkspaceDocument creates parent directories in workspace', async () => {
  const { syncRoot, workspaceRoot, service } = await makeFixture();
  const result = await service.createWorkspaceDocument({
    parentSyncRelDir: 'Deep/Nested',
    fileName: 'File.md',
  });
  assert.equal(result.syncRelPath, 'Deep/Nested/File.md');
  assert.equal(result.sourceAbsPath, path.join(workspaceRoot, 'Deep/Nested/File.md'));
  await fs.access(result.sourceAbsPath); // no throw = file exists
});
